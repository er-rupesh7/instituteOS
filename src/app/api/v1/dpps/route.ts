import type { NextRequest } from "next/server";
import { z } from "zod";
import { STUDENT_LEVELS } from "@/types/domain";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const createDppSchema = z.object({
  title: z.string().trim().min(3).max(160),
  batchId: z.string().uuid().optional(),
  topicId: z.string().uuid().optional(),
  targetLevel: z.enum(STUDENT_LEVELS).optional(),
  questionIds: z.array(z.string().uuid()).min(1).max(50),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request);
    const admin = createSupabaseAdminClient();

    const { data, error } = await admin
      .from("dpps")
      .select("id, title, batch_id, topic_id, target_level, due_date, created_at")
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return apiError("DPP_FETCH_FAILED", "Failed to load DPPs", 500);
    }

    return apiSuccess({ dpps: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "dpp:manage");
    const body = await request.json().catch(() => null);
    const parsed = createDppSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid DPP payload", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: dpp, error } = await admin
      .from("dpps")
      .insert({
        organization_id: ctx.organizationId,
        title: parsed.data.title,
        batch_id: parsed.data.batchId ?? null,
        topic_id: parsed.data.topicId ?? null,
        target_level: parsed.data.targetLevel ?? null,
        question_ids: parsed.data.questionIds,
        due_date: parsed.data.dueDate ?? null,
        created_by: ctx.userId,
      })
      .select("id, title, target_level, due_date")
      .single();

    if (error || !dpp) {
      return apiError("DPP_CREATE_FAILED", "Could not create DPP", 500);
    }

    return apiSuccess({ dpp }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error", 500);
  }
}
