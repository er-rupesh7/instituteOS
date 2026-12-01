import type { NextRequest } from "next/server";
import { z } from "zod";
import { leadCreateSchema, leadStageUpdateSchema, uuidSchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/security/audit";

const publicLeadSchema = leadCreateSchema.extend({
  organizationSlug: z.string().trim().min(2).max(50).optional(),
});

const patchLeadSchema = leadStageUpdateSchema.extend({
  leadId: uuidSchema,
  nextFollowUpAt: z.string().datetime().optional(),
});

export async function GET(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    const ctx = await resolveTenantContext(request, "crm:read");
    const admin = createSupabaseAdminClient();

    const stage = request.nextUrl.searchParams.get("stage");
    let query = admin
      .from("leads")
      .select(
        "id, full_name, phone, email, guardian_name, guardian_phone, interested_course, target_exam, current_class, source, stage, tracking_code, notes, created_at, updated_at",
      )
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (stage) {
      query = query.eq("stage", stage);
    }

    const { data, error } = await query;
    if (error) {
      return apiError("CRM_FETCH_FAILED", "Failed to load leads", 500);
    }

    return apiSuccess({ leads: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error loading leads", 500);
  }
}

export async function POST(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet. Connect Supabase in .env.local to store enquiries.",
      503,
    );
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit(`lead:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return apiError("RATE_LIMITED", "Too many enquiries submitted.", 429);
  }

  const body = await request.json().catch(() => null);
  const parsed = publicLeadSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid enquiry fields",
      400,
      parsed.error.flatten(),
    );
  }

  const payload = parsed.data;
  const admin = createSupabaseAdminClient();
  const targetSlug = payload.organizationSlug || env.defaultInstituteSlug;

  const { data: org } = await admin
    .from("organizations")
    .select("id, name, status")
    .eq("slug", targetSlug)
    .maybeSingle();

  if (!org || org.status !== "active") {
    return apiError("ORG_NOT_FOUND", "Coaching institute not found", 404);
  }

  const trackingCode = `ENQ-${Date.now().toString(36).toUpperCase()}`;

  const { data: lead, error } = await admin
    .from("leads")
    .insert({
      organization_id: org.id,
      full_name: payload.fullName,
      phone: payload.phone,
      email: payload.email || null,
      guardian_name: payload.guardianName,
      guardian_phone: payload.guardianPhone || null,
      interested_course: payload.interestedCourse,
      target_exam: payload.targetExam,
      current_class: payload.currentClass,
      source: payload.source,
      notes: payload.notes ?? null,
      tracking_code: trackingCode,
      stage: "new",
    })
    .select("id, full_name, guardian_name, interested_course, stage, tracking_code, created_at")
    .single();

  if (error || !lead) {
    return apiError("CRM_CREATE_FAILED", "Could not save enquiry", 500);
  }

  // Record initial lead tracking activity
  await admin.from("lead_activities").insert({
    organization_id: org.id,
    lead_id: lead.id,
    activity_type: "note",
    summary: `Enquiry submitted via ${payload.source} for ${payload.interestedCourse} (${payload.targetExam})`,
  });

  // Notify institute admins, management, and counsellors
  const { data: staffMembers } = await admin
    .from("organization_memberships")
    .select("user_id")
    .eq("organization_id", org.id)
    .eq("status", "active")
    .in("role", ["owner", "director", "admin", "management", "counsellor"]);

  if (staffMembers && staffMembers.length > 0) {
    await admin.from("notifications").insert(
      staffMembers.map((m) => ({
        organization_id: org.id,
        recipient_user_id: m.user_id,
        channel: "in_app",
        template_code: "NEW_ADMISSION_ENQUIRY",
        title: `New Admission Enquiry: ${payload.fullName}`,
        body: `Guardian: ${payload.guardianName} • Course: ${payload.interestedCourse} • Ref: ${trackingCode}`,
        payload_json: { leadId: lead.id, trackingCode, source: payload.source },
        status: "queued",
      })),
    );
  }

  return apiSuccess({ lead }, 201);
}

export async function PATCH(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    const ctx = await resolveTenantContext(request, "crm:write");
    const body = await request.json().catch(() => null);
    const parsed = patchLeadSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid lead update", 400);
    }

    const { leadId, stage, notes, nextFollowUpAt } = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: existing } = await admin
      .from("leads")
      .select("id, stage")
      .eq("id", leadId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (!existing) {
      return apiError("LEAD_NOT_FOUND", "Lead not found in your institute", 404);
    }

    const { data: updated, error } = await admin
      .from("leads")
      .update({
        stage,
        ...(notes !== undefined ? { notes } : {}),
      })
      .eq("id", leadId)
      .eq("organization_id", ctx.organizationId)
      .select("id, stage, notes, updated_at")
      .single();

    if (error || !updated) {
      return apiError("LEAD_UPDATE_FAILED", "Could not update lead stage", 500);
    }

    await admin.from("lead_activities").insert({
      organization_id: ctx.organizationId,
      lead_id: leadId,
      actor_id: ctx.userId,
      activity_type: "stage_change",
      summary: `Stage changed from ${existing.stage} to ${stage}${notes ? ` — ${notes}` : ""}`,
      next_follow_up_at: nextFollowUpAt ?? null,
    });

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: "crm.lead_stage_updated",
      entityType: "lead",
      entityId: leadId,
      before: { stage: existing.stage },
      after: { stage },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ lead: updated });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected lead update error", 500);
  }
}
