import type { NextRequest } from "next/server";
import { scholarshipDecisionSchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/security/audit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ awardId: string }> },
) {
  try {
    const ctx = await resolveTenantContext(request, "scholarship:approve");
    const { awardId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = scholarshipDecisionSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid scholarship decision", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: award } = await admin
      .from("scholarship_awards")
      .select(
        "id, attempt_id, recommended_percent, status, test_attempts!inner(status, proctoring_status)",
      )
      .eq("id", awardId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    const joined = award as unknown as {
      id: string;
      attempt_id: string;
      recommended_percent: number;
      status: string;
      test_attempts: { status: string; proctoring_status: string };
    } | null;

    if (!joined) {
      return apiError("AWARD_NOT_FOUND", "Scholarship award not found", 404);
    }

    if (
      joined.test_attempts.status !== "evaluated" ||
      (joined.test_attempts.proctoring_status !== "not_required" &&
        joined.test_attempts.proctoring_status !== "cleared")
    ) {
      return apiError(
        "INTEGRITY_HOLD",
        "Scholarship cannot be approved until attempt is evaluated and integrity-cleared",
        409,
      );
    }

    const { status, approvedPercent, reason } = parsed.data;
    const { error } = await admin
      .from("scholarship_awards")
      .update({
        status,
        approved_percent: status === "rejected" ? 0 : approvedPercent,
        approved_by: ctx.userId,
        reason,
      })
      .eq("id", awardId)
      .eq("organization_id", ctx.organizationId);

    if (error) {
      return apiError("AWARD_UPDATE_FAILED", "Failed to update award", 500);
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: `scholarship.${status}`,
      entityType: "scholarship_award",
      entityId: awardId,
      before: {
        status: joined.status,
        recommendedPercent: joined.recommended_percent,
      },
      after: { status, approvedPercent, reason },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ awardId, status, approvedPercent });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error updating scholarship", 500);
  }
}
