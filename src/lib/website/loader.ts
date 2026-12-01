import { validateEnvironment } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  loadDeploymentBrandingConfig,
  mapDbBrandingToOverride,
  mergeBrandingConfig,
  type DbOrgBrandingRow,
} from "@/lib/branding/resolver";
import type { InstituteBrandingConfig } from "@/lib/branding/schema";
import {
  createDefaultInstituteSections,
  getPublishedVisibleSections,
  websitePageSectionsSchema,
  type WebsiteSection,
} from "@/lib/website/sections";

export interface PublicCourseItem {
  id: string;
  title: string;
  target_exam: string;
  eligibility: string;
  batch_schedule: string;
  fee_summary: string;
}

export interface PublicFacultyItem {
  id: string;
  full_name: string;
  designation: string;
  subject_specialty: string;
  qualification: string;
  experience_years: number;
  photo_url: string | null;
  bio: string;
}

export interface PublicTopperItem {
  id: string;
  student_name: string;
  exam_name: string;
  rank_or_score: string;
  achievement_year: number;
  photo_url: string | null;
  quote: string;
}

export interface PublicTestimonialItem {
  id: string;
  author_name: string;
  author_role: "student" | "parent";
  cohort_label: string;
  quote: string;
  rating: number;
}

export interface PublicAnnouncementItem {
  id: string;
  title: string;
  summary: string;
  category: "admission" | "scholarship" | "upcoming_test" | "general";
  cta_label: string;
  cta_href: string;
}

export interface PublicUpcomingTestItem {
  id: string;
  title: string;
  test_type: string;
  duration_minutes: number;
  starts_at: string | null;
}

export interface PublicInstitutePayload {
  source: "database" | "deployment_config";
  supabaseConfigured: boolean;
  organizationId: string | null;
  organizationSlug: string;
  branding: InstituteBrandingConfig;
  sections: WebsiteSection[];
  courses: PublicCourseItem[];
  faculty: PublicFacultyItem[];
  toppers: PublicTopperItem[];
  testimonials: PublicTestimonialItem[];
  announcements: PublicAnnouncementItem[];
  upcomingTests: PublicUpcomingTestItem[];
}

export async function loadPublicInstitutePayload(
  requestedSlug?: string,
): Promise<PublicInstitutePayload | null> {
  if (requestedSlug === "__local") {
    return null;
  }
  const env = validateEnvironment();
  const deploymentBranding = loadDeploymentBrandingConfig();
  const targetSlug = requestedSlug || env.defaultInstituteSlug;

  if (!env.supabaseServerReady) {
    // Only render the configured deployment institute at root or matching slug
    if (requestedSlug && requestedSlug !== targetSlug) {
      return null;
    }
    return {
      source: "deployment_config",
      supabaseConfigured: false,
      organizationId: null,
      organizationSlug: targetSlug,
      branding: deploymentBranding,
      sections: getPublishedVisibleSections(
        createDefaultInstituteSections(deploymentBranding),
      ),
      courses: [],
      faculty: [],
      toppers: [],
      testimonials: [],
      announcements: [],
      upcomingTests: [],
    };
  }

  const admin = createSupabaseAdminClient();
  let orgQuery = admin
    .from("organizations")
    .select("id, name, slug, status")
    .eq("status", "active");

  if (requestedSlug) {
    orgQuery = orgQuery.eq("slug", requestedSlug);
  } else {
    orgQuery = orgQuery.eq("slug", targetSlug);
  }

  let { data: org } = await orgQuery.maybeSingle();

  // If root `/` didn't match DEFAULT_INSTITUTE_SLUG, pick the first active institute
  if (!org && !requestedSlug) {
    const { data: firstOrg } = await admin
      .from("organizations")
      .select("id, name, slug, status")
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    org = firstOrg;
  }

  if (!org) {
    if (requestedSlug) return null;
    return {
      source: "deployment_config",
      supabaseConfigured: true,
      organizationId: null,
      organizationSlug: targetSlug,
      branding: deploymentBranding,
      sections: getPublishedVisibleSections(
        createDefaultInstituteSections(deploymentBranding),
      ),
      courses: [],
      faculty: [],
      toppers: [],
      testimonials: [],
      announcements: [],
      upcomingTests: [],
    };
  }

  const [
    brandingRes,
    pageVersionRes,
    coursesRes,
    facultyRes,
    toppersRes,
    testimonialsRes,
    announcementsRes,
    testsRes,
  ] = await Promise.all([
    admin
      .from("organization_branding")
      .select("*")
      .eq("organization_id", org.id)
      .maybeSingle(),
    admin
      .from("website_page_versions")
      .select("sections_json, version_number")
      .eq("organization_id", org.id)
      .eq("status", "published")
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from("public_courses")
      .select("id, title, target_exam, eligibility, batch_schedule, fee_summary")
      .eq("organization_id", org.id)
      .eq("is_published", true)
      .order("display_order", { ascending: true }),
    admin
      .from("faculty_members")
      .select(
        "id, full_name, designation, subject_specialty, qualification, experience_years, photo_url, bio",
      )
      .eq("organization_id", org.id)
      .eq("is_published", true)
      .order("display_order", { ascending: true }),
    // Explicit consent check in code alongside DB CHECK + RLS
    admin
      .from("topper_achievements")
      .select(
        "id, student_name, exam_name, rank_or_score, achievement_year, photo_url, quote",
      )
      .eq("organization_id", org.id)
      .eq("is_published", true)
      .eq("publication_consent_granted", true)
      .order("display_order", { ascending: true }),
    admin
      .from("testimonials")
      .select("id, author_name, author_role, cohort_label, quote, rating")
      .eq("organization_id", org.id)
      .eq("is_published", true)
      .eq("publication_consent_granted", true)
      .order("created_at", { ascending: false }),
    admin
      .from("announcements")
      .select("id, title, summary, category, cta_label, cta_href")
      .eq("organization_id", org.id)
      .eq("is_published", true)
      .order("starts_at", { ascending: false }),
    admin
      .from("tests")
      .select("id, title, test_type, duration_minutes, starts_at")
      .eq("organization_id", org.id)
      .eq("status", "published")
      .in("test_type", ["admission", "scholarship"])
      .order("starts_at", { ascending: true })
      .limit(5),
  ]);

  const effectiveBranding = brandingRes.data
    ? mergeBrandingConfig(
        deploymentBranding,
        mapDbBrandingToOverride(brandingRes.data as unknown as DbOrgBrandingRow),
      )
    : mergeBrandingConfig(deploymentBranding, { instituteName: org.name });

  let sections = createDefaultInstituteSections(effectiveBranding);
  if (pageVersionRes.data?.sections_json) {
    const parsed = websitePageSectionsSchema.safeParse(
      pageVersionRes.data.sections_json,
    );
    if (parsed.success && parsed.data.length > 0) {
      sections = parsed.data;
    }
  }

  return {
    source: "database",
    supabaseConfigured: true,
    organizationId: org.id,
    organizationSlug: org.slug,
    branding: effectiveBranding,
    sections: getPublishedVisibleSections(sections),
    courses: (coursesRes.data ?? []) as PublicCourseItem[],
    faculty: (facultyRes.data ?? []) as PublicFacultyItem[],
    toppers: (toppersRes.data ?? []) as PublicTopperItem[],
    testimonials: (testimonialsRes.data ?? []) as PublicTestimonialItem[],
    announcements: (announcementsRes.data ?? []) as PublicAnnouncementItem[],
    upcomingTests: (testsRes.data ?? []) as PublicUpcomingTestItem[],
  };
}
