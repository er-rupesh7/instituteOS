import type { NextRequest } from "next/server";
import { proctoringEventSchema } from "@/lib/validators";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "attempt:take");
    const body = await request.json().catch(() => null);
    const parsed = proctoringEventSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid proctoring telemetry", 400);
    }

    const payload = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: attempt } = await admin
      .from("test_attempts")
      .select("id, integrity_risk_score, students!inner(user_id)")
      .eq("id", payload.attemptId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    const joined = attempt as unknown as {
      id: string;
      integrity_risk_score: number;
      students: { user_id: string };
    } | null;

    if (!joined || joined.students.user_id !== ctx.userId) {
      return apiError("ATTEMPT_NOT_FOUND", "Attempt not found", 404);
    }

    await admin.from("proctoring_events").insert({
      organization_id: ctx.organizationId,
      attempt_id: payload.attemptId,
      event_type: payload.eventType,
      severity: payload.severity,
      metadata_json: payload.metadata,
    });

    // Advisory risk score only; NEVER auto-penalize student from telemetry
    const nextRisk = joined.integrity_risk_score + payload.severity;
    await admin
      .from("test_attempts")
      .update({
        integrity_risk_score: nextRisk,
      })
      .eq("id", payload.attemptId);

    return apiSuccess({ recorded: true, integrityRiskScore: nextRisk }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error logging event", 500);
  }
}
