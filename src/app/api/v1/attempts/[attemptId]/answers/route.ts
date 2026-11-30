import type { NextRequest } from "next/server";
import { autosaveAnswersSchema } from "@/lib/validators";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";

const DEADLINE_GRACE_MS = 15_000;

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ attemptId: string }> },
) {
  try {
    const ctx = await resolveTenantContext(request, "attempt:take");
    const { attemptId } = await context.params;

    const rl = checkRateLimit(`autosave:${ctx.userId}:${attemptId}`, 60, 60_000);
    if (!rl.allowed) {
      return apiError("RATE_LIMITED", "Autosave rate limit exceeded", 429);
    }

    const body = await request.json().catch(() => null);
    const parsed = autosaveAnswersSchema.safeParse(body);
    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid answer batch", 400);
    }

    const admin = createSupabaseAdminClient();

    const { data: attempt } = await admin
      .from("test_attempts")
      .select(
        "id, status, server_deadline_at, students!inner(user_id)",
      )
      .eq("id", attemptId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    const joinedAttempt = attempt as unknown as {
      id: string;
      status: string;
      server_deadline_at: string;
      students: { user_id: string };
    } | null;

    if (!joinedAttempt || joinedAttempt.students.user_id !== ctx.userId) {
      return apiError("ATTEMPT_NOT_FOUND", "Attempt not found", 404);
    }

    if (joinedAttempt.status !== "in_progress") {
      return apiError("ATTEMPT_LOCKED", "Attempt has already been submitted", 409);
    }

    if (Date.now() > Date.parse(joinedAttempt.server_deadline_at) + DEADLINE_GRACE_MS) {
      return apiError("EXAM_EXPIRED", "Server deadline has passed", 409);
    }

    const rows = parsed.data.answers.map((ans) => ({
      organization_id: ctx.organizationId,
      attempt_id: attemptId,
      question_id: ans.questionId,
      selected_answer_json: ans.selectedAnswer,
      is_marked_for_review: ans.isMarkedForReview,
      time_spent_sec: ans.timeSpentSec,
      client_sequence: ans.clientSequence,
      updated_at: new Date().toISOString(),
    }));

    const { error } = await admin
      .from("attempt_answers")
      .upsert(rows, { onConflict: "attempt_id,question_id" });

    if (error) {
      return apiError("AUTOSAVE_FAILED", "Failed to save answers", 500);
    }

    return apiSuccess({
      savedCount: rows.length,
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected autosave error", 500);
  }
}
