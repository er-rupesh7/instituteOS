import { Globe, LayoutDashboard } from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { validateEnvironment } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { loadDeploymentBrandingConfig } from "@/lib/branding/resolver";
import {
  createDefaultInstituteSections,
  websitePageSectionsSchema,
} from "@/lib/website/sections";
import {
  WebsiteBuilderClient,
  type CmsAnnouncementRow,
  type CmsCourseRow,
  type CmsFacultyRow,
  type CmsTopperRow,
} from "@/components/modules/WebsiteBuilderClient";
import { Link } from "@/i18n/navigation";

const WEBSITE_NAV = [
  { href: "/admin", label: "Admin Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/admin/website", label: "Website Builder", icon: <Globe className="h-4 w-4" /> },
] as const;

export default async function AdminWebsiteBuilderPage() {
  const env = validateEnvironment();
  const deploymentBranding = loadDeploymentBrandingConfig();

  if (!env.supabaseServerReady) {
    return (
      <PortalShell
        portalTitle="Website Builder"
        portalSubtitle="Configure public homepage & sections"
        variant="sidebar"
        tone="admin"
        navItems={WEBSITE_NAV}
      >
        <WebsiteBuilderClient
          supabaseReady={false}
          initialSections={createDefaultInstituteSections(deploymentBranding)}
          latestPublishedVersion={null}
          initialCourses={[]}
          initialFaculty={[]}
          initialToppers={[]}
          initialAnnouncements={[]}
        />
      </PortalShell>
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <PortalShell
        portalTitle="Website Builder"
        variant="sidebar"
        tone="admin"
        navItems={WEBSITE_NAV}
      >
        <Card>
          <CardHeader>
            <CardTitle>Sign In Required</CardTitle>
            <CardDescription>
              Sign in as Institute Director, Admin, or Management to edit the public website.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/login/staff"
              className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white"
            >
              Management Sign In
            </Link>
          </CardContent>
        </Card>
      </PortalShell>
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: membership } = await admin
    .from("organization_memberships")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("status", "active")
    .in("role", ["owner", "director", "admin", "management"])
    .limit(1)
    .maybeSingle();

  if (!membership) {
    return (
      <PortalShell
        portalTitle="Website Builder"
        variant="sidebar"
        navItems={WEBSITE_NAV}
      >
        <Card>
          <CardHeader>
            <CardTitle>Access Denied</CardTitle>
            <CardDescription>
              Website Builder requires Director, Admin, or Management permissions.
            </CardDescription>
          </CardHeader>
        </Card>
      </PortalShell>
    );
  }

  const orgId = membership.organization_id;
  const [versionsRes, coursesRes, facultyRes, toppersRes, announcementsRes] =
    await Promise.all([
      admin
        .from("website_page_versions")
        .select("version_number, status, sections_json")
        .eq("organization_id", orgId)
        .order("version_number", { ascending: false })
        .limit(5),
      admin
        .from("public_courses")
        .select("id, title, target_exam, eligibility, batch_schedule, fee_summary, is_published")
        .eq("organization_id", orgId)
        .order("display_order", { ascending: true }),
      admin
        .from("faculty_members")
        .select("id, full_name, designation, subject_specialty, qualification, experience_years, photo_url, is_published")
        .eq("organization_id", orgId)
        .order("display_order", { ascending: true }),
      admin
        .from("topper_achievements")
        .select("id, student_name, exam_name, rank_or_score, achievement_year, publication_consent_granted, is_published")
        .eq("organization_id", orgId)
        .order("display_order", { ascending: true }),
      admin
        .from("announcements")
        .select("id, title, summary, category, is_published")
        .eq("organization_id", orgId)
        .order("starts_at", { ascending: false }),
    ]);

  const versions = versionsRes.data ?? [];
  const latest = versions.find((v) => v.status === "draft") ?? versions[0];
  const latestPub = versions.find((v) => v.status === "published");
  const parsedSections = latest?.sections_json
    ? websitePageSectionsSchema.safeParse(latest.sections_json)
    : null;

  return (
    <PortalShell
      portalTitle="Institute Website Builder"
      portalSubtitle="Drag & Drop Sections • Preview • Publish"
      variant="sidebar"
      tone="admin"
      navItems={WEBSITE_NAV}
    >
      <WebsiteBuilderClient
        supabaseReady={true}
        initialSections={
          parsedSections?.success
            ? parsedSections.data
            : createDefaultInstituteSections(deploymentBranding)
        }
        latestPublishedVersion={latestPub?.version_number ?? null}
        initialCourses={(coursesRes.data ?? []) as CmsCourseRow[]}
        initialFaculty={(facultyRes.data ?? []) as CmsFacultyRow[]}
        initialToppers={(toppersRes.data ?? []) as CmsTopperRow[]}
        initialAnnouncements={(announcementsRes.data ?? []) as CmsAnnouncementRow[]}
      />
    </PortalShell>
  );
}
