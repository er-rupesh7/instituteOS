import type { NextRequest } from "next/server";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  evaluateAttempt,
  type CorrectAnswer,
  type ScorableQuestion,
  type StudentSelectedAnswer,
} from "@/lib/domain/scoring";
import { assignStudentLevel, type LevelBand } from "@/lib/domain/leveling";
import {
  evaluateScholarship,
  type ScholarshipSlab,
} from "@/lib/domain/scholarship";
import { detectWeakTopics } from "@/lib/domain/remedial";
import { recordAuditLog } from "@/lib/security/audit";
import type { ProctoringStatus, QuestionType } from "@/types/domain";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ attemptId: string }> },
) {
  try {
    const ctx = await resolveTenantContext(request, "attempt:take");
    const { attemptId } = await context.params;
    const admin = createSupabaseAdminClient();

    const { data: attempt } = await admin
      .from("test_attempts")
      .select(
        "id, test_id, student_id, status, proctoring_status, students!inner(user_id)",
      )
      .eq("id", attemptId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    const joined = attempt as unknown as {
      id: string;
      test_id: string;
      student_id: string;
      status: string;
      proctoring_status: ProctoringStatus;
      students: { user_id: string };
    } | null;

    if (!joined || joined.students.user_id !== ctx.userId) {
      return apiError("ATTEMPT_NOT_FOUND", "Attempt not found", 404);
    }

    // Idempotent return if already evaluated
    if (joined.status === "evaluated" || joined.status === "submitted") {
      const { data: existingResult } = await admin
        .from("attempt_results")
        .select("*")
        .eq("attempt_id", attemptId)
        .maybeSingle();

      return apiSuccess({
        alreadySubmitted: true,
        result: existingResult,
      });
    }

    // Atomic conditional transition prevents double-scoring on concurrent clicks
    const submittedAt = new Date().toISOString();
    const { data: claimed, error: claimErr } = await admin
      .from("test_attempts")
      .update({
        status: "submitted",
        submitted_at: submittedAt,
      })
      .eq("id", attemptId)
      .eq("status", "in_progress")
      .select("id")
      .maybeSingle();

    if (claimErr || !claimed) {
      const { data: existingResult } = await admin
        .from("attempt_results")
        .select("*")
        .eq("attempt_id", attemptId)
        .maybeSingle();
      return apiSuccess({
        alreadySubmitted: true,
        result: existingResult,
      });
    }

    const { data: tqRows } = await admin
      .from("test_questions")
      .select(
        "question_id, marks_positive, marks_negative, questions!inner(subject_id, topic_id, question_type)",
      )
      .eq("organization_id", ctx.organizationId)
      .eq("test_id", joined.test_id);

    const { data: keyRows } = await admin
      .from("question_answer_keys")
      .select("question_id, correct_answer_json")
      .eq("organization_id", ctx.organizationId)
      .in(
        "question_id",
        (tqRows ?? []).map((r) => r.question_id),
      );

    const keyMap = new Map(
      (keyRows ?? []).map((k) => [
        k.question_id,
        k.correct_answer_json as CorrectAnswer,
      ]),
    );

    const scorable: ScorableQuestion[] = (tqRows ?? []).map((row) => {
      const q = (row as unknown as {
        question_id: string;
        marks_positive: number;
        marks_negative: number;
        questions: {
          subject_id: string;
          topic_id: string | null;
          question_type: QuestionType;
        };
      });
      return {
        questionId: q.question_id,
        subjectId: q.questions.subject_id,
        topicId: q.questions.topic_id,
        questionType: q.questions.question_type,
        marksPositive: Number(q.marks_positive),
        marksNegative: Number(q.marks_negative),
        correctAnswer: keyMap.get(q.question_id) ?? { optionId: "" },
      };
    });

    const { data: answerRows } = await admin
      .from("attempt_answers")
      .select("question_id, selected_answer_json")
      .eq("organization_id", ctx.organizationId)
      .eq("attempt_id", attemptId);

    const scoreResult = evaluateAttempt(
      scorable,
      (answerRows ?? []).map((a) => ({
        questionId: a.question_id,
        selectedAnswer: a.selected_answer_json as StudentSelectedAnswer,
      })),
    );

    const { data: insertedResult, error: resErr } = await admin
      .from("attempt_results")
      .insert({
        organization_id: ctx.organizationId,
        attempt_id: attemptId,
        student_id: joined.student_id,
        test_id: joined.test_id,
        total_marks: scoreResult.totalMarks,
        max_marks: scoreResult.maxMarks,
        percentage: scoreResult.percentage,
        correct_count: scoreResult.correctCount,
        wrong_count: scoreResult.wrongCount,
        unattempted_count: scoreResult.unattemptedCount,
        topic_breakdown_json: scoreResult.topicBreakdown,
      })
      .select("*")
      .single();

    if (resErr) {
      return apiError("RESULT_PERSIST_FAILED", "Failed to save score", 500);
    }

    await admin
      .from("test_attempts")
      .update({
        status: "evaluated",
        evaluated_at: new Date().toISOString(),
      })
      .eq("id", attemptId);

    // Assign student level from active level policy
    const { data: levelPolicy } = await admin
      .from("level_policies")
      .select("id, version_number, bands_json")
      .eq("organization_id", ctx.organizationId)
      .eq("is_active", true)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const assignedLevel = assignStudentLevel(
      scoreResult.percentage,
      (levelPolicy?.bands_json as LevelBand[] | undefined) ?? undefined,
    );

    await admin.from("student_level_assignments").insert({
      organization_id: ctx.organizationId,
      student_id: joined.student_id,
      attempt_id: attemptId,
      policy_id: levelPolicy?.id ?? null,
      policy_version: levelPolicy?.version_number ?? 1,
      assigned_level: assignedLevel,
      assigned_by: "system",
    });

    await admin
      .from("students")
      .update({ current_level: assignedLevel })
      .eq("id", joined.student_id)
      .eq("organization_id", ctx.organizationId);

    // Weak topic detection
    const weakTopics = detectWeakTopics(scoreResult.topicBreakdown);
    if (weakTopics.length > 0) {
      await admin.from("student_weak_topics").upsert(
        weakTopics.map((wt) => ({
          organization_id: ctx.organizationId,
          student_id: joined.student_id,
          topic_id: wt.topicId,
          rolling_accuracy: wt.accuracyPercent,
          attempts_count: wt.attemptedCount,
          status: "identified",
        })),
        { onConflict: "student_id,topic_id" },
      );
    }

    // Versioned scholarship recommendation (strictly gated by proctoring_status)
    const { data: scholarshipPolicy } = await admin
      .from("scholarship_policies")
      .select("id, version_number, slabs_json")
      .eq("organization_id", ctx.organizationId)
      .eq("is_active", true)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (scholarshipPolicy) {
      const schEval = evaluateScholarship({
        percentage: scoreResult.percentage,
        attemptStatus: "evaluated",
        proctoringStatus: joined.proctoring_status,
        policyId: scholarshipPolicy.id,
        policyVersion: scholarshipPolicy.version_number,
        slabs: (scholarshipPolicy.slabs_json as ScholarshipSlab[]) ?? [],
      });

      if (schEval.eligible && schEval.recommendedPercent > 0) {
        await admin.from("scholarship_awards").upsert(
          {
            organization_id: ctx.organizationId,
            student_id: joined.student_id,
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

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: "attempt.submitted_and_evaluated",
      entityType: "test_attempt",
      entityId: attemptId,
      after: {
        totalMarks: scoreResult.totalMarks,
        percentage: scoreResult.percentage,
        assignedLevel,
      },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({
      alreadySubmitted: false,
      result: insertedResult,
      assignedLevel,
      weakTopicsDetected: weakTopics.length,
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error submitting attempt", 500);
  }
}
