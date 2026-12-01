import type { NextRequest } from "next/server";
import { staffRegisterOrgSchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/supabase/browser";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { recordAuditLog } from "@/lib/security/audit";
import { DEFAULT_LEVEL_BANDS } from "@/lib/domain/leveling";

export async function POST(request: NextRequest) {
  if (process.env.ALLOW_PUBLIC_ORG_ONBOARDING !== "true") {
    return apiError(
      "PUBLIC_ONBOARDING_DISABLED",
      "Public institute self-onboarding is disabled. Provision new institutes from /super-admin or enable ALLOW_PUBLIC_ORG_ONBOARDING=true for initial setup.",
      403,
    );
  }

  if (!isSupabaseConfigured()) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured on the server.",
      503,
    );
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit(`onboard:${ip}`, 5, 15 * 60_000);
  if (!rl.allowed) {
    return apiError("RATE_LIMITED", "Too many onboarding attempts.", 429);
  }

  const body = await request.json().catch(() => null);
  const parsed = staffRegisterOrgSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "VALIDATION_ERROR",
      "Invalid onboarding payload",
      400,
      parsed.error.flatten(),
    );
  }

  const data = parsed.data;
  const admin = createSupabaseAdminClient();

  const { data: existingOrg } = await admin
    .from("organizations")
    .select("id")
    .eq("slug", data.organizationSlug)
    .maybeSingle();

  if (existingOrg) {
    return apiError(
      "SLUG_TAKEN",
      "This institute URL slug is already registered.",
      409,
    );
  }

  const { data: createdUser, error: authErr } =
    await admin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.fullName },
    });

  if (authErr || !createdUser.user) {
    return apiError(
      "AUTH_CREATE_FAILED",
      authErr?.message ?? "Failed to create owner account",
      400,
    );
  }

  const userId = createdUser.user.id;

  const { data: org, error: orgErr } = await admin
    .from("organizations")
    .insert({
      name: data.organizationName,
      slug: data.organizationSlug,
      default_locale: data.defaultLocale,
    })
    .select("id, name, slug, default_locale")
    .single();

  if (orgErr || !org) {
    await admin.auth.admin.deleteUser(userId);
    return apiError("ORG_CREATE_FAILED", "Failed to create organization", 500);
  }

  await admin.from("profiles").upsert({
    id: userId,
    full_name: data.fullName,
    email: data.email,
    preferred_locale: data.defaultLocale,
  });

  const { data: branch } = await admin
    .from("branches")
    .insert({
      organization_id: org.id,
      name: "Main Campus",
      code: "MAIN",
      is_default: true,
    })
    .select("id")
    .single();

  await admin.from("organization_memberships").insert({
    organization_id: org.id,
    user_id: userId,
    branch_id: branch?.id ?? null,
    role: "owner",
    status: "active",
  });

  const { data: starterPlan } = await admin
    .from("saas_plans")
    .select("id")
    .eq("code", "starter")
    .maybeSingle();

  if (starterPlan) {
    await admin.from("saas_subscriptions").insert({
      organization_id: org.id,
      plan_id: starterPlan.id,
      status: "trialing",
    });
  }

  await admin.from("level_policies").insert({
    organization_id: org.id,
    name: "Standard 5-Tier Placement",
    version_number: 1,
    bands_json: DEFAULT_LEVEL_BANDS,
    is_active: true,
  });

  await admin.from("scholarship_policies").insert({
    organization_id: org.id,
    name: "Admission Merit Scholarship v1",
    version_number: 1,
    slabs_json: [
      { minPercent: 95, discountPercent: 75, label: "Merit Platinum" },
      { minPercent: 85, discountPercent: 50, label: "Merit Gold" },
      { minPercent: 75, discountPercent: 25, label: "Merit Silver" },
    ],
    is_active: true,
    created_by: userId,
  });

  await admin.from("organization_branding").insert({
    organization_id: org.id,
    institute_name: data.organizationName,
    short_name: data.organizationName.slice(0, 24),
    default_locale: data.defaultLocale,
    updated_by: userId,
  });

  await admin.from("institute_payment_settings").insert({
    organization_id: org.id,
    account_holder_name: data.organizationName,
    updated_by: userId,
  });

  await recordAuditLog({
    organizationId: org.id,
    actorUserId: userId,
    actorRole: "owner",
    action: "organization.onboarded",
    entityType: "organization",
    entityId: org.id,
    after: { slug: org.slug, name: org.name },
    ipAddress: ip,
  });

  return apiSuccess({ organization: org, ownerUserId: userId }, 201);
}
