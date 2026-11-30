import type { NextRequest } from "next/server";
import crypto from "crypto";
import { startAttemptSchema } from "@/lib/validators";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { deterministicShuffle, type QuestionOption } from "@/lib/domain/scoring";

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "attempt:take");
    const body = await request.json().catch(() => null);
    const parsed = startAttemptSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid request", 400);
    }

    const admin = createSupabaseAdminClient();
    const { testId, deviceCheckPassed } = parsed.data;

    const { data: student } = await admin
      .from("students")
      .select("id, is_minor")
      .eq("organization_id", ctx.organizationId)
      .eq("user_id", ctx.userId)
      .maybeSingle();

    if (!student) {
      return apiError(
        "STUDENT_PROFILE_MISSING",
        "Student record not linked to your account",
        403,
      );
    }

    const { data: test } = await admin
      .from("tests")
      .select(
        "id, title, duration_minutes, starts_at, ends_at, shuffle_questions, shuffle_options, proctoring_enabled, snapshot_interval_sec, max_tab_switches, status",
      )
      .eq("organization_id", ctx.organizationId)
      .eq("id", testId)
      .maybeSingle();

    if (!test || test.status !== "published") {
      return apiError("TEST_UNAVAILABLE", "Test is not active", 404);
    }

    const nowMs = Date.now();
    if (test.starts_at && nowMs < Date.parse(test.starts_at)) {
      return apiError("TEST_NOT_STARTED", "Test window has not started yet", 403);
    }
    if (test.ends_at && nowMs > Date.parse(test.ends_at)) {
      return apiError("TEST_WINDOW_CLOSED", "Test window has closed", 403);
    }

    if (test.proctoring_enabled) {
      const { data: consent } = await admin
        .from("consent_records")
        .select("id")
        .eq("organization_id", ctx.organizationId)
        .eq("student_id", student.id)
        .eq("consent_type", "camera_proctoring")
        .eq("status", "granted")
        .maybeSingle();

      if (!consent) {
        return apiError(
          "CONSENT_REQUIRED",
          "Verified guardian camera consent is required before starting a proctored test",
          403,
        );
      }

      if (!deviceCheckPassed) {
        return apiError(
          "CAMERA_CHECK_REQUIRED",
          "Complete camera and device permission check before starting",
          400,
        );
      }
    }

    // Idempotent start / resume after refresh or network drop
    let { data: attempt } = await admin
      .from("test_attempts")
      .select(
        "id, status, proctoring_status, shuffle_seed, started_at, server_deadline_at, submitted_at",
      )
      .eq("organization_id", ctx.organizationId)
      .eq("test_id", test.id)
      .eq("student_id", student.id)
      .maybeSingle();

    if (!attempt) {
      const startedAt = new Date(nowMs);
      const durationDeadline = new Date(
        nowMs + test.duration_minutes * 60_000,
      );
      const testEnd = test.ends_at ? new Date(test.ends_at) : null;
      const serverDeadline =
        testEnd && testEnd.getTime() < durationDeadline.getTime()
          ? testEnd
          : durationDeadline;

      const shuffleSeed = crypto.randomBytes(16).toString("hex");

      const { data: created, error: createErr } = await admin
        .from("test_attempts")
        .insert({
          organization_id: ctx.organizationId,
          test_id: test.id,
          student_id: student.id,
          status: "in_progress",
          proctoring_status: test.proctoring_enabled
            ? "pending_review"
            : "not_required",
          shuffle_seed: shuffleSeed,
          started_at: startedAt.toISOString(),
          server_deadline_at: serverDeadline.toISOString(),
        })
        .select(
          "id, status, proctoring_status, shuffle_seed, started_at, server_deadline_at, submitted_at",
        )
        .single();

      if (createErr || !created) {
        return apiError("ATTEMPT_START_FAILED", "Could not start attempt", 500);
      }
      attempt = created;
    }

    // Fetch questions WITHOUT answer keys
    const { data: testQuestions } = await admin
      .from("test_questions")
      .select(
        "sort_order, marks_positive, marks_negative, questions!inner(id, question_type, stem_md, options_json)",
      )
      .eq("organization_id", ctx.organizationId)
      .eq("test_id", test.id)
      .order("sort_order", { ascending: true });

    type JoinedTQ = {
      sort_order: number;
      marks_positive: number;
      marks_negative: number;
      questions: {
        id: string;
        question_type: string;
        stem_md: string;
        options_json: QuestionOption[];
      };
    };

    const rawItems = (testQuestions ?? []) as unknown as JoinedTQ[];
    const orderedItems = test.shuffle_questions
      ? deterministicShuffle(rawItems, `${attempt.shuffle_seed}:q`)
      : rawItems;

    const projectedQuestions = orderedItems.map((item) => ({
      questionId: item.questions.id,
      questionType: item.questions.question_type,
      stemMd: item.questions.stem_md,
      marksPositive: item.marks_positive,
      marksNegative: item.marks_negative,
      options: test.shuffle_options
        ? deterministicShuffle(
            item.questions.options_json ?? [],
            `${attempt.shuffle_seed}:${item.questions.id}`,
          )
        : (item.questions.options_json ?? []),
    }));

    const { data: savedAnswers } = await admin
      .from("attempt_answers")
      .select(
        "question_id, selected_answer_json, is_marked_for_review, time_spent_sec, client_sequence",
      )
      .eq("organization_id", ctx.organizationId)
      .eq("attempt_id", attempt.id);

    return apiSuccess({
      attempt,
      test: {
        id: test.id,
        title: test.title,
        proctoringEnabled: test.proctoring_enabled,
        snapshotIntervalSec: test.snapshot_interval_sec,
        maxTabSwitches: test.max_tab_switches,
      },
      questions: projectedQuestions,
      savedAnswers: savedAnswers ?? [],
      serverNow: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error starting attempt", 500);
  }
}
