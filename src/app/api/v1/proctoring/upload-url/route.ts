import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";

const uploadRequestSchema = z.object({
  attemptId: z.string().uuid(),
  sequence: z.number().int().min(1).max(1000),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "attempt:take");
    const body = await request.json().catch(() => null);
    const parsed = uploadRequestSchema.safeParse(body);
    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid snapshot upload request", 400);
    }

    const { attemptId, sequence } = parsed.data;
    const rl = checkRateLimit(`snap:${ctx.userId}:${attemptId}`, 10, 60_000);
    if (!rl.allowed) {
      return apiError("RATE_LIMITED", "Snapshot upload rate limit exceeded", 429);
    }

    const admin = createSupabaseAdminClient();
    const { data: attempt } = await admin
      .from("test_attempts")
      .select("id, status, students!inner(user_id)")
      .eq("id", attemptId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    const joined = attempt as unknown as {
      id: string;
      status: string;
      students: { user_id: string };
    } | null;

    if (!joined || joined.students.user_id !== ctx.userId) {
      return apiError("ATTEMPT_NOT_FOUND", "Attempt not found", 404);
    }

    if (joined.status !== "in_progress") {
      return apiError("ATTEMPT_LOCKED", "Attempt is not active", 409);
    }

    const storagePath = `${ctx.organizationId}/${attemptId}/snap_${sequence}_${Date.now()}.webp`;

    const { data: signed, error: signErr } = await admin.storage
      .from("proctoring-snapshots")
      .createSignedUploadUrl(storagePath);

    if (signErr || !signed) {
      return apiError("SIGNED_URL_FAILED", "Could not mint upload URL", 500);
    }

    await admin.from("proctoring_snapshots").insert({
      organization_id: ctx.organizationId,
      attempt_id: attemptId,
      storage_path: storagePath,
      upload_status: "pending",
    });

    return apiSuccess({
      uploadUrl: signed.signedUrl,
      token: signed.token,
      storagePath,
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error minting upload URL", 500);
  }
}
