import type { NextRequest } from "next/server";
import { consentGrantSchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/security/audit";

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "consent:read");
    const studentId = request.nextUrl.searchParams.get("studentId");
    const admin = createSupabaseAdminClient();

    let query = admin
      .from("consent_records")
      .select(
        "id, student_id, guardian_id, consent_type, policy_version, status, verification_method, granted_at, revoked_at",
      )
      .eq("organization_id", ctx.organizationId)
      .order("granted_at", { ascending: false })
      .limit(50);

    if (studentId) {
      query = query.eq("student_id", studentId);
    }

    const { data, error } = await query;
    if (error) {
      return apiError("CONSENT_FETCH_FAILED", "Failed to load consents", 500);
    }

    return apiSuccess({ consents: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "consent:write");
    const body = await request.json().catch(() => null);
    const parsed = consentGrantSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid consent submission",
        400,
        parsed.error.flatten(),
      );
    }

    const payload = parsed.data;
    const admin = createSupabaseAdminClient();

    // Verify student and guardian link belong to the resolved tenant
    const { data: link } = await admin
      .from("student_guardians")
      .select("id")
      .eq("organization_id", ctx.organizationId)
      .eq("student_id", payload.studentId)
      .eq("guardian_id", payload.guardianId)
      .maybeSingle();

    if (!link) {
      return apiError(
        "GUARDIAN_LINK_MISSING",
        "Guardian is not linked to this student within your institute",
        403,
      );
    }

    const ip = getClientIp(request);
    const userAgent = request.headers.get("user-agent") ?? "unknown";

    const { data: consent, error } = await admin
      .from("consent_records")
      .insert({
        organization_id: ctx.organizationId,
        student_id: payload.studentId,
        guardian_id: payload.guardianId,
        consent_type: payload.consentType,
        policy_version: payload.policyVersion,
        status: "granted",
        verification_method: payload.verificationMethod,
        ip_address: ip,
        user_agent: userAgent,
      })
      .select("id, consent_type, policy_version, status, granted_at")
      .single();

    if (error || !consent) {
      return apiError("CONSENT_SAVE_FAILED", "Could not record consent", 500);
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: "consent.granted",
      entityType: "consent_record",
      entityId: consent.id,
      after: {
        studentId: payload.studentId,
        consentType: payload.consentType,
        policyVersion: payload.policyVersion,
      },
      ipAddress: ip,
    });

    return apiSuccess({ consent }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error saving consent", 500);
  }
}
