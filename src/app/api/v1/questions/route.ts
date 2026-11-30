import type { NextRequest } from "next/server";
import { createQuestionSchema } from "@/lib/validators";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "questions:read");
    const admin = createSupabaseAdminClient();

    const subjectId = request.nextUrl.searchParams.get("subjectId");
    let query = admin
      .from("questions")
      .select(
        "id, subject_id, topic_id, question_type, difficulty, stem_md, options_json, marks_positive, marks_negative, tags, created_at",
      )
      .eq("organization_id", ctx.organizationId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(100);

    if (subjectId) {
      query = query.eq("subject_id", subjectId);
    }

    const { data, error } = await query;
    if (error) {
      return apiError("QUESTIONS_FETCH_FAILED", "Failed to load questions", 500);
    }

    return apiSuccess({ questions: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "questions:write");
    const body = await request.json().catch(() => null);
    const parsed = createQuestionSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid question payload",
        400,
        parsed.error.flatten(),
      );
    }

    const payload = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: subject } = await admin
      .from("subjects")
      .select("id")
      .eq("id", payload.subjectId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (!subject) {
      return apiError("SUBJECT_NOT_FOUND", "Subject not found in institute", 404);
    }

    const { data: question, error: qErr } = await admin
      .from("questions")
      .insert({
        organization_id: ctx.organizationId,
        subject_id: payload.subjectId,
        topic_id: payload.topicId ?? null,
        question_type: payload.questionType,
        difficulty: payload.difficulty,
        stem_md: payload.stemMd,
        options_json: payload.options,
        marks_positive: payload.marksPositive,
        marks_negative: payload.marksNegative,
        tags: payload.tags,
        created_by: ctx.userId,
      })
      .select("id, question_type, difficulty, created_at")
      .single();

    if (qErr || !question) {
      return apiError("QUESTION_CREATE_FAILED", "Failed to save question", 500);
    }

    // Store correct answer strictly in the isolated staff-only answer key table
    const { error: keyErr } = await admin.from("question_answer_keys").insert({
      question_id: question.id,
      organization_id: ctx.organizationId,
      correct_answer_json: payload.correctAnswer,
      explanation_md: payload.explanationMd,
    });

    if (keyErr) {
      await admin.from("questions").delete().eq("id", question.id);
      return apiError(
        "ANSWER_KEY_CREATE_FAILED",
        "Failed to save isolated answer key",
        500,
      );
    }

    return apiSuccess({ question }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error creating question", 500);
  }
}
