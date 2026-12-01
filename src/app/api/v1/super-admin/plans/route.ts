import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { AuthContextError } from "@/lib/auth/tenant";
import { resolveSuperAdminContext } from "@/lib/auth/super-admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { recordAuditLog } from "@/lib/security/audit";

const upsertPlanSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9_]+$/),
  name: z.string().trim().min(2).max(120),
  priceMonthlyInr: z.number().int().min(0).max(500000),
  priceYearlyInr: z.number().int().min(0).max(5000000),
  maxStudents: z.number().int().min(1).max(1000000),
  maxStorageGb: z.number().int().min(1).max(100000),
  featuresJson: z.record(z.string(), z.boolean()).default({}),
  isActive: z.boolean().default(true),
});

export async function GET(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    await resolveSuperAdminContext(request);
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("saas_plans")
      .select("*")
      .order("price_monthly_inr", { ascending: true });

    if (error) {
      return apiError("PLANS_FETCH_FAILED", "Failed to load SaaS plans", 500);
    }

    return apiSuccess({ plans: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error", 500);
  }
}

export async function PUT(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    const sa = await resolveSuperAdminContext(request);
    const body = await request.json().catch(() => null);
    const parsed = upsertPlanSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid SaaS plan payload", 400);
    }

    const p = parsed.data;
    const admin = createSupabaseAdminClient();
    const { data: plan, error } = await admin
      .from("saas_plans")
      .upsert(
        {
          code: p.code,
          name: p.name,
          price_monthly_inr: p.priceMonthlyInr,
          price_yearly_inr: p.priceYearlyInr,
          max_students: p.maxStudents,
          max_storage_gb: p.maxStorageGb,
          features_json: p.featuresJson,
          is_active: p.isActive,
        },
        { onConflict: "code" },
      )
      .select("*")
      .single();

    if (error || !plan) {
      return apiError("PLAN_SAVE_FAILED", "Could not save SaaS plan", 500);
    }

    await recordAuditLog({
      organizationId: null,
      actorUserId: sa.userId,
      actorRole: "super_admin",
      action: "super_admin.plan_upserted",
      entityType: "saas_plan",
      entityId: plan.id,
      after: p,
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ plan });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error saving plan", 500);
  }
}
