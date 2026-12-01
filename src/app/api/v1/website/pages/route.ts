import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import {
  createDefaultInstituteSections,
  normalizeSectionOrders,
  websitePageSectionsSchema,
} from "@/lib/website/sections";
import {
  loadDeploymentBrandingConfig,
  mapDbBrandingToOverride,
  mergeBrandingConfig,
  type DbOrgBrandingRow,
} from "@/lib/branding/resolver";
import { recordAuditLog } from "@/lib/security/audit";

const savePageSchema = z.object({
  slug: z.string().trim().min(1).max(60).default("home"),
  title: z.string().trim().min(2).max(160).default("Institute Home"),
  action: z.enum(["save_draft", "publish"]),
  changeSummary: z.string().trim().max(300).default(""),
  sections: websitePageSectionsSchema,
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
    const ctx = await resolveTenantContext(request, "website:manage");
    const admin = createSupabaseAdminClient();

    const [
      brandingRes,
      versionsRes,
      coursesRes,
      facultyRes,
      toppersRes,
      testimonialsRes,
      announcementsRes,
    ] = await Promise.all([
      admin
        .from("organization_branding")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .maybeSingle(),
      admin
        .from("website_page_versions")
        .select(
          "id, version_number, status, sections_json, change_summary, published_at, created_at",
        )
        .eq("organization_id", ctx.organizationId)
        .order("version_number", { ascending: false })
        .limit(10),
      admin
        .from("public_courses")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .order("display_order", { ascending: true }),
      admin
        .from("faculty_members")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .order("display_order", { ascending: true }),
      admin
        .from("topper_achievements")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .order("display_order", { ascending: true }),
      admin
        .from("testimonials")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .order("created_at", { ascending: false }),
      admin
        .from("announcements")
        .select("*")
        .eq("organization_id", ctx.organizationId)
        .order("starts_at", { ascending: false }),
    ]);

    const deployment = loadDeploymentBrandingConfig();
    const effectiveBranding = brandingRes.data
      ? mergeBrandingConfig(
          deployment,
          mapDbBrandingToOverride(brandingRes.data as unknown as DbOrgBrandingRow),
        )
      : deployment;

    const versions = versionsRes.data ?? [];
    const latestDraft =
      versions.find((v) => v.status === "draft") ?? versions[0] ?? null;
    const latestPublished =
      versions.find((v) => v.status === "published") ?? null;

    const activeSections = latestDraft?.sections_json
      ? websitePageSectionsSchema.parse(latestDraft.sections_json)
      : createDefaultInstituteSections(effectiveBranding);

    return apiSuccess({
      sections: normalizeSectionOrders(activeSections),
      latestPublishedVersion: latestPublished?.version_number ?? null,
      versions,
      items: {
        courses: coursesRes.data ?? [],
        faculty: facultyRes.data ?? [],
        toppers: toppersRes.data ?? [],
        testimonials: testimonialsRes.data ?? [],
        announcements: announcementsRes.data ?? [],
      },
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Failed to load website builder", 500);
  }
}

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
    const ctx = await resolveTenantContext(request, "website:manage");
    const body = await request.json().catch(() => null);
    const parsed = savePageSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid website builder payload",
        400,
        parsed.error.flatten(),
      );
    }

    const { slug, title, action, changeSummary, sections } = parsed.data;
    const normalizedSections = normalizeSectionOrders(sections);
    const admin = createSupabaseAdminClient();

    // Ensure parent website_pages row exists for this org & slug
    const { data: page, error: pageErr } = await admin
      .from("website_pages")
      .upsert(
        {
          organization_id: ctx.organizationId,
          slug,
          title,
          is_published: action === "publish",
          updated_by: ctx.userId,
        },
        { onConflict: "organization_id,slug" },
      )
      .select("id")
      .single();

    if (pageErr || !page) {
      return apiError("PAGE_UPSERT_FAILED", "Failed to save page record", 500);
    }

    const { data: latest } = await admin
      .from("website_page_versions")
      .select("version_number")
      .eq("page_id", page.id)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVersion = (latest?.version_number ?? 0) + 1;

    if (action === "publish") {
      await admin
        .from("website_page_versions")
        .update({ status: "archived" })
        .eq("page_id", page.id)
        .eq("organization_id", ctx.organizationId)
        .eq("status", "published");
    }

    const { data: version, error: verErr } = await admin
      .from("website_page_versions")
      .insert({
        organization_id: ctx.organizationId,
        page_id: page.id,
        version_number: nextVersion,
        status: action === "publish" ? "published" : "draft",
        sections_json: normalizedSections,
        change_summary: changeSummary || (action === "publish" ? "Published update" : "Saved draft"),
        created_by: ctx.userId,
        published_by: action === "publish" ? ctx.userId : null,
        published_at: action === "publish" ? new Date().toISOString() : null,
      })
      .select("id, version_number, status, published_at, created_at")
      .single();

    if (verErr || !version) {
      return apiError("VERSION_SAVE_FAILED", "Could not store page version", 500);
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action:
        action === "publish"
          ? "website.page_published"
          : "website.draft_saved",
      entityType: "website_page_version",
      entityId: version.id,
      after: {
        slug,
        versionNumber: nextVersion,
        sectionCount: normalizedSections.length,
      },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ version, sections: normalizedSections }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected website save error", 500);
  }
}
