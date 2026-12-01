import type { NextRequest } from "next/server";
import { z } from "zod";
import { LOCALES } from "@/types/domain";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { AuthContextError } from "@/lib/auth/tenant";
import { resolveSuperAdminContext } from "@/lib/auth/super-admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { recordAuditLog } from "@/lib/security/audit";
import { DEFAULT_LEVEL_BANDS } from "@/lib/domain/leveling";

const createInstituteSchema = z.object({
  name: z.string().trim().min(2).max(140),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .regex(/^[a-z0-9-]+$/),
  defaultLocale: z.enum(LOCALES).default("en"),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default("#1d4ed8"),
  planCode: z.string().trim().min(2).max(40).default("starter"),
});

const patchInstituteSchema = z.object({
  organizationId: z.string().uuid(),
  name: z.string().trim().min(2).max(140).optional(),
  status: z.enum(["active", "suspended"]).optional(),
  planCode: z.string().trim().min(2).max(40).optional(),
  subscriptionStatus: z
    .enum(["trialing", "active", "past_due", "canceled"])
    .optional(),
});

export async function POST(request: NextRequest) {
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
    const parsed = createInstituteSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid institute payload",
        400,
        parsed.error.flatten(),
      );
    }

    const payload = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: existing } = await admin
      .from("organizations")
      .select("id")
      .eq("slug", payload.slug)
      .maybeSingle();

    if (existing) {
      return apiError("SLUG_TAKEN", "Institute slug already exists", 409);
    }

    const { data: org, error: orgErr } = await admin
      .from("organizations")
      .insert({
        name: payload.name,
        slug: payload.slug,
        default_locale: payload.defaultLocale,
        primary_color: payload.primaryColor,
        status: "active",
      })
      .select("*")
      .single();

    if (orgErr || !org) {
      return apiError("ORG_CREATE_FAILED", "Could not create institute", 500);
    }

    await admin.from("organization_branding").insert({
      organization_id: org.id,
      institute_name: payload.name,
      short_name: payload.name.slice(0, 24),
      primary_color: payload.primaryColor,
      default_locale: payload.defaultLocale,
      updated_by: sa.userId,
    });

    await admin.from("institute_payment_settings").insert({
      organization_id: org.id,
      account_holder_name: payload.name,
      updated_by: sa.userId,
    });

    await admin.from("level_policies").insert({
      organization_id: org.id,
      name: "Standard 5-Tier Placement",
      version_number: 1,
      bands_json: DEFAULT_LEVEL_BANDS,
      is_active: true,
    });

    const { data: plan } = await admin
      .from("saas_plans")
      .select("id")
      .eq("code", payload.planCode)
      .maybeSingle();

    if (plan) {
      await admin.from("saas_subscriptions").insert({
        organization_id: org.id,
        plan_id: plan.id,
        status: "trialing",
      });
    }

    await recordAuditLog({
      organizationId: org.id,
      actorUserId: sa.userId,
      actorRole: "super_admin",
      action: "super_admin.institute_created",
      entityType: "organization",
      entityId: org.id,
      after: { name: org.name, slug: org.slug, planCode: payload.planCode },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ institute: org }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error creating institute", 500);
  }
}

export async function PATCH(request: NextRequest) {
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
    const parsed = patchInstituteSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid update payload", 400);
    }

    const payload = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: existing } = await admin
      .from("organizations")
      .select("id, name, status")
      .eq("id", payload.organizationId)
      .maybeSingle();

    if (!existing) {
      return apiError("ORG_NOT_FOUND", "Institute not found", 404);
    }

    if (payload.name || payload.status) {
      await admin
        .from("organizations")
        .update({
          ...(payload.name ? { name: payload.name } : {}),
          ...(payload.status ? { status: payload.status } : {}),
        })
        .eq("id", payload.organizationId);
    }

    if (payload.planCode || payload.subscriptionStatus) {
      let planId: string | undefined;
      if (payload.planCode) {
        const { data: plan } = await admin
          .from("saas_plans")
          .select("id")
          .eq("code", payload.planCode)
          .maybeSingle();
        if (!plan) {
          return apiError("PLAN_NOT_FOUND", "SaaS plan code not found", 404);
        }
        planId = plan.id;
      }

      const { data: existingSub } = await admin
        .from("saas_subscriptions")
        .select("id")
        .eq("organization_id", payload.organizationId)
        .maybeSingle();

      if (existingSub) {
        await admin
          .from("saas_subscriptions")
          .update({
            ...(planId ? { plan_id: planId } : {}),
            ...(payload.subscriptionStatus
              ? { status: payload.subscriptionStatus }
              : {}),
          })
          .eq("organization_id", payload.organizationId);
      } else if (planId) {
        await admin.from("saas_subscriptions").insert({
          organization_id: payload.organizationId,
          plan_id: planId,
          status: payload.subscriptionStatus ?? "active",
        });
      }
    }

    await recordAuditLog({
      organizationId: payload.organizationId,
      actorUserId: sa.userId,
      actorRole: "super_admin",
      action: "super_admin.institute_updated",
      entityType: "organization",
      entityId: payload.organizationId,
      before: existing,
      after: payload,
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ updated: true, organizationId: payload.organizationId });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error updating institute", 500);
  }
}
