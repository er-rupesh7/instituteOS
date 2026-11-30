import type { NextRequest } from "next/server";
import { proctoringReviewSchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/security/audit";
import {
  evaluateScholarship,
  type ScholarshipSlab,
} from "@/lib/domain/scholarship";
import type { AttemptStatus } from "@/types/domain";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ attemptId: string }> },
) {
  try {
    const ctx = await resolveTenantContext(request, "proctoring:review");
    const { attemptId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = proctoringReviewSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid review decision", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: attempt } = await admin
      .from("test_attempts")
      .select("id, student_id, status, proctoring_status")
      .eq("id", attemptId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (!attempt) {
      return apiError("ATTEMPT_NOT_FOUND", "Attempt not found", 404);
    }

    const { decision, reviewNotes } = parsed.data;
    const { error } = await admin
      .from("test_attempts")
      .update({
        proctoring_status: decision,
        reviewed_by: ctx.userId,
        review_notes: reviewNotes,
      })
      .eq("id", attemptId)
      .eq("organization_id", ctx.organizationId);

    if (error) {
      return apiError("REVIEW_SAVE_FAILED", "Could not save review", 500);
    }

    // If cleared and already evaluated, generate pending scholarship recommendation
    if (decision === "cleared" && attempt.status === "evaluated") {
      const { data: result } = await admin
        .from("attempt_results")
        .select("percentage")
        .eq("attempt_id", attemptId)
        .maybeSingle();

      const { data: policy } = await admin
        .from("scholarship_policies")
        .select("id, version_number, slabs_json")
        .eq("organization_id", ctx.organizationId)
        .eq("is_active", true)
        .order("version_number", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (result && policy) {
        const schEval = evaluateScholarship({
          percentage: Number(result.percentage),
          attemptStatus: attempt.status as AttemptStatus,
          proctoringStatus: "cleared",
          policyId: policy.id,
          policyVersion: policy.version_number,
          slabs: (policy.slabs_json as ScholarshipSlab[]) ?? [],
        });

        if (schEval.eligible && schEval.recommendedPercent > 0) {
          await admin.from("scholarship_awards").upsert(
            {
              organization_id: ctx.organizationId,
              student_id: attempt.student_id,
              attempt_id: attemptId,
              policy_id: schEval.policyId,
              policy_version: schEval.policyVersion,
              recommended_percent: schEval.recommendedPercent,
              status: "pending_approval",
            },
            { onConflict: "attempt_id" },
          );
        }
      }
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: "proctoring.reviewed",
      entityType: "test_attempt",
      entityId: attemptId,
      before: { proctoringStatus: attempt.proctoring_status },
      after: { proctoringStatus: decision, reviewNotes },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ attemptId, proctoringStatus: decision });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error reviewing proctoring", 500);
  }
}
