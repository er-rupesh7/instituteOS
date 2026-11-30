import type { NextRequest } from "next/server";
import { createTestSchema } from "@/lib/validators";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { isStaffRole } from "@/lib/auth/rbac";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "tests:read");
    const admin = createSupabaseAdminClient();

    let query = admin
      .from("tests")
      .select(
        "id, title, description, test_type, duration_minutes, starts_at, ends_at, proctoring_enabled, status, created_at",
      )
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (!isStaffRole(ctx.role)) {
      query = query.eq("status", "published");
    }

    const { data, error } = await query;
    if (error) {
      return apiError("TESTS_FETCH_FAILED", "Failed to load tests", 500);
    }

    return apiSuccess({ tests: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "tests:write");
    const body = await request.json().catch(() => null);
    const parsed = createTestSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid test payload",
        400,
        parsed.error.flatten(),
      );
    }

    const payload = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: validQuestions } = await admin
      .from("questions")
      .select("id, marks_positive, marks_negative")
      .eq("organization_id", ctx.organizationId)
      .in("id", payload.questionIds);

    if (!validQuestions || validQuestions.length !== payload.questionIds.length) {
      return apiError(
        "INVALID_QUESTIONS",
        "One or more questions do not belong to this organization",
        400,
      );
    }

    const { data: test, error: testErr } = await admin
      .from("tests")
      .insert({
        organization_id: ctx.organizationId,
        title: payload.title,
        description: payload.description,
        test_type: payload.testType,
        duration_minutes: payload.durationMinutes,
        starts_at: payload.startsAt ?? null,
        ends_at: payload.endsAt ?? null,
        shuffle_questions: payload.shuffleQuestions,
        shuffle_options: payload.shuffleOptions,
        proctoring_enabled: payload.proctoringEnabled,
        snapshot_interval_sec: payload.snapshotIntervalSec,
        max_tab_switches: payload.maxTabSwitches,
        status: "published",
        created_by: ctx.userId,
      })
      .select("id, title, status, duration_minutes, proctoring_enabled")
      .single();

    if (testErr || !test) {
      return apiError("TEST_CREATE_FAILED", "Failed to create test", 500);
    }

    const qMap = new Map(validQuestions.map((q) => [q.id, q]));
    const rows = payload.questionIds.map((qId, index) => {
      const q = qMap.get(qId)!;
      return {
        organization_id: ctx.organizationId,
        test_id: test.id,
        question_id: qId,
        sort_order: index,
        marks_positive: q.marks_positive,
        marks_negative: q.marks_negative,
      };
    });

    const { error: linkErr } = await admin.from("test_questions").insert(rows);
    if (linkErr) {
      await admin.from("tests").delete().eq("id", test.id);
      return apiError("TEST_QUESTIONS_FAILED", "Failed to attach questions", 500);
    }

    return apiSuccess({ test }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error creating test", 500);
  }
}
