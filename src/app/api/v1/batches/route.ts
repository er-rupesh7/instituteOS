import type { NextRequest } from "next/server";
import { z } from "zod";
import { STUDENT_LEVELS } from "@/types/domain";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const createBatchSchema = z.object({
  name: z.string().trim().min(2).max(120),
  courseName: z.string().trim().min(2).max(120),
  targetLevel: z.enum(STUDENT_LEVELS).optional(),
  capacity: z.number().int().min(1).max(1000).default(60),
});

export async function GET(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request);
    const admin = createSupabaseAdminClient();

    const { data, error } = await admin
      .from("batches")
      .select("id, name, course_name, target_level, capacity, created_at")
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false });

    if (error) {
      return apiError("BATCHES_FETCH_FAILED", "Failed to load batches", 500);
    }

    return apiSuccess({ batches: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error", 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "batches:manage");
    const body = await request.json().catch(() => null);
    const parsed = createBatchSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid batch payload", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: batch, error } = await admin
      .from("batches")
      .insert({
        organization_id: ctx.organizationId,
        name: parsed.data.name,
        course_name: parsed.data.courseName,
        target_level: parsed.data.targetLevel ?? null,
        capacity: parsed.data.capacity,
      })
      .select("id, name, course_name, target_level, capacity")
      .single();

    if (error || !batch) {
      return apiError("BATCH_CREATE_FAILED", "Could not create batch", 500);
    }

    return apiSuccess({ batch }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error", 500);
  }
}
