import type { NextRequest } from "next/server";
import { z } from "zod";
import { leadCreateSchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";

const publicLeadSchema = leadCreateSchema.extend({
  organizationSlug: z.string().trim().min(2).max(50),
});

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "crm:read");
    const admin = createSupabaseAdminClient();

    const stage = request.nextUrl.searchParams.get("stage");
    let query = admin
      .from("leads")
      .select(
        "id, full_name, phone, email, target_exam, current_class, source, stage, notes, created_at, updated_at",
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

  const { data: org } = await admin
    .from("organizations")
    .select("id, status")
    .eq("slug", payload.organizationSlug)
    .maybeSingle();

  if (!org || org.status !== "active") {
    return apiError("ORG_NOT_FOUND", "Coaching institute not found", 404);
  }

  const { data: lead, error } = await admin
    .from("leads")
    .insert({
      organization_id: org.id,
      full_name: payload.fullName,
      phone: payload.phone,
      email: payload.email || null,
      target_exam: payload.targetExam,
      current_class: payload.currentClass,
      source: payload.source,
      notes: payload.notes ?? null,
      stage: "new",
    })
    .select("id, full_name, stage, created_at")
    .single();

  if (error || !lead) {
    return apiError("CRM_CREATE_FAILED", "Could not save enquiry", 500);
  }

  return apiSuccess({ lead }, 201);
}
