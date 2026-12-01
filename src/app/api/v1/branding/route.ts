import type { NextRequest } from "next/server";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import {
  loadDeploymentBrandingConfig,
  mapDbBrandingToOverride,
  mergeBrandingConfig,
  type DbOrgBrandingRow,
} from "@/lib/branding/resolver";
import { updateOrgBrandingSchema } from "@/lib/branding/schema";
import { recordAuditLog } from "@/lib/security/audit";

export async function GET(request: NextRequest) {
  const deployment = loadDeploymentBrandingConfig();
  const envStatus = validateEnvironment();
  const orgSlug = request.nextUrl.searchParams.get("orgSlug");

  if (!envStatus.supabaseServerReady) {
    return apiSuccess({
      source: "deployment_config",
      branding: deployment,
    });
  }

  try {
    const admin = createSupabaseAdminClient();

    if (orgSlug) {
      const { data: org } = await admin
        .from("organizations")
        .select("id, status")
        .eq("slug", orgSlug)
        .maybeSingle();

      if (!org || org.status !== "active") {
        return apiError("ORG_NOT_FOUND", "Institute not found", 404);
      }

      const { data: row } = await admin
        .from("organization_branding")
        .select("*")
        .eq("organization_id", org.id)
        .maybeSingle();

      const merged = row
        ? mergeBrandingConfig(
            deployment,
            mapDbBrandingToOverride(row as unknown as DbOrgBrandingRow),
          )
        : deployment;

      return apiSuccess({
        source: row ? "organization_db" : "deployment_config",
        organizationId: org.id,
        branding: merged,
      });
    }

    const ctx = await resolveTenantContext(request);
    const { data: row } = await admin
      .from("organization_branding")
      .select("*")
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    const merged = row
      ? mergeBrandingConfig(
          deployment,
          mapDbBrandingToOverride(row as unknown as DbOrgBrandingRow),
        )
      : deployment;

    return apiSuccess({
      source: row ? "organization_db" : "deployment_config",
      organizationId: ctx.organizationId,
      branding: merged,
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiSuccess({
        source: "deployment_config",
        branding: deployment,
      });
    }
    return apiError("INTERNAL_ERROR", "Failed to load branding", 500);
  }
}

export async function PUT(request: NextRequest) {
  const envStatus = validateEnvironment();
  if (!envStatus.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are required to persist institute branding",
      503,
    );
  }

  try {
    const ctx = await resolveTenantContext(request, "org:manage");
    const body = await request.json().catch(() => null);
    const parsed = updateOrgBrandingSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid branding configuration",
        400,
        parsed.error.flatten(),
      );
    }

    const deployment = loadDeploymentBrandingConfig();
    const admin = createSupabaseAdminClient();

    const { data: existingRow } = await admin
      .from("organization_branding")
      .select("*")
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    const base = existingRow
      ? mergeBrandingConfig(
          deployment,
          mapDbBrandingToOverride(existingRow as unknown as DbOrgBrandingRow),
        )
      : deployment;

    const merged = mergeBrandingConfig(base, parsed.data);

    const { error } = await admin.from("organization_branding").upsert({
      organization_id: ctx.organizationId,
      institute_name: merged.instituteName,
      short_name: merged.shortName,
      logo_url: merged.logoPath,
      favicon_url: merged.faviconPath,
      primary_color: merged.primaryColor,
      secondary_color: merged.secondaryColor,
      theme_mode: merged.theme,
      login_title: merged.login.title,
      login_subtitle: merged.login.subtitle,
      header_tagline: merged.headerTagline,
      website_title: merged.website.title,
      website_description: merged.website.description,
      footer_text: merged.footerText,
      contact_email: merged.contact.email || null,
      contact_phone: merged.contact.phone || null,
      address: merged.contact.address || null,
      social_links_json: merged.socialLinks,
      default_locale: merged.defaultLocale,
      available_locales: merged.availableLocales,
      receipt_footer_text: merged.receiptBranding.footerText,
      report_header_text: merged.reportBranding.headerText,
      notification_sender_name: merged.notificationBranding.senderName,
      custom_domain: merged.customDomain || null,
      updated_by: ctx.userId,
    });

    if (error) {
      return apiError("BRANDING_SAVE_FAILED", "Failed to save branding", 500);
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: "organization.branding_updated",
      entityType: "organization_branding",
      entityId: ctx.organizationId,
      after: merged,
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ branding: merged });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error saving branding", 500);
  }
}
