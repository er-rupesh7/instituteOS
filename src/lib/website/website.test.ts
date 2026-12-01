import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadDeploymentBrandingConfig } from "@/lib/branding/resolver";
import {
  WEBSITE_SECTION_TYPES,
  addWebsiteSection,
  createDefaultInstituteSections,
  getPublishedVisibleSections,
  reorderWebsiteSections,
  toggleWebsiteSectionVisibility,
} from "./sections";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: mockGetUser },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: mockFrom,
  }),
}));

describe("Dynamic Homepage Builder, Publishing, Tenant Isolation & Enquiry CRM", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://demo123.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "a".repeat(32);
    process.env.SUPABASE_SERVICE_ROLE_KEY = "b".repeat(32);
  });

  it("supports creating all 10 reusable section types, drag-and-drop reordering, and visibility toggles", () => {
    const branding = loadDeploymentBrandingConfig("config/institute.config.json");
    let sections = createDefaultInstituteSections(branding);
    const initialCount = sections.length;

    for (const type of WEBSITE_SECTION_TYPES) {
      sections = addWebsiteSection(sections, type, { title: `Custom ${type}` });
    }
    expect(sections).toHaveLength(initialCount + WEBSITE_SECTION_TYPES.length);

    // Reorder last section to position 0
    const lastId = sections[sections.length - 1]!.id;
    sections = reorderWebsiteSections(sections, sections.length - 1, 0);
    expect(sections[0]?.id).toBe(lastId);
    expect(sections.map((s) => s.order)).toEqual(
      sections.map((_, i) => i),
    );

    // Unpublish/hide section
    sections = toggleWebsiteSectionVisibility(sections, lastId, false);
    const visible = getPublishedVisibleSections(sections);
    expect(visible.some((s) => s.id === lastId)).toBe(false);
  });

  it("denies cross-institute website edits when user requests another organization's website", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "admin-org-a", email: "admin@orga.in" } },
      error: null,
    });
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: async () => ({
            data: [
              {
                organization_id: "11111111-1111-4111-8111-111111111111",
                role: "admin",
                status: "active",
                organizations: {
                  id: "11111111-1111-4111-8111-111111111111",
                  slug: "org-a",
                  status: "active",
                },
              },
            ],
            error: null,
          }),
        }),
      }),
    });

    const { POST } = await import("@/app/api/v1/website/pages/route");
    const req = new NextRequest("http://localhost/api/v1/website/pages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-organization-id": "22222222-2222-4222-8222-222222222222",
      },
      body: JSON.stringify({
        slug: "home",
        title: "Home",
        action: "publish",
        sections: [],
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("publishes a versioned page with sequential version increment and audit log", async () => {
    const branding = loadDeploymentBrandingConfig("config/institute.config.json");
    const sections = createDefaultInstituteSections(branding);
    const insertedAudit: unknown[] = [];

    mockGetUser.mockResolvedValue({
      data: { user: { id: "director-1", email: "director@apex.in" } },
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "organization_memberships") {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({
                data: [
                  {
                    organization_id: "11111111-1111-4111-8111-111111111111",
                    role: "director",
                    status: "active",
                    organizations: {
                      id: "11111111-1111-4111-8111-111111111111",
                      slug: "apex",
                      status: "active",
                    },
                  },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "website_pages") {
        return {
          upsert: () => ({
            select: () => ({
              single: async () => ({ data: { id: "page-1" }, error: null }),
            }),
          }),
        };
      }
      if (table === "website_page_versions") {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: { version_number: 2 },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              eq: () => ({
                eq: async () => ({ error: null }),
              }),
            }),
          }),
          insert: (payload: { version_number: number; status: string }) => ({
            select: () => ({
              single: async () => ({
                data: {
                  id: "ver-3",
                  version_number: payload.version_number,
                  status: payload.status,
                  published_at: "2026-12-01T00:00:00Z",
                  created_at: "2026-12-01T00:00:00Z",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "audit_logs") {
        return {
          insert: async (row: unknown) => {
            insertedAudit.push(row);
            return { error: null };
          },
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/v1/website/pages/route");
    const req = new NextRequest("http://localhost/api/v1/website/pages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: "home",
        title: "Apex Home",
        action: "publish",
        sections,
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      success: boolean;
      data: { version: { version_number: number; status: string } };
    };
    expect(json.success).toBe(true);
    expect(json.data.version.version_number).toBe(3);
    expect(json.data.version.status).toBe("published");
    expect(insertedAudit).toHaveLength(1);
  });

  it("creates an admission enquiry lead, tracking activity, and admin notification", async () => {
    const notificationsInserted: unknown[] = [];
    const activitiesInserted: unknown[] = [];

    mockFrom.mockImplementation((table: string) => {
      if (table === "organizations") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "10000000-0000-4000-8000-000000000001",
                  name: "Apex Science Academy",
                  status: "active",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "leads") {
        return {
          insert: (row: { tracking_code: string; full_name: string }) => ({
            select: () => ({
              single: async () => ({
                data: {
                  id: "lead-1",
                  full_name: row.full_name,
                  guardian_name: "Rajesh Kulkarni",
                  interested_course: "Arjuna JEE",
                  stage: "new",
                  tracking_code: row.tracking_code,
                  created_at: "2026-12-01T00:00:00Z",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "lead_activities") {
        return {
          insert: async (row: unknown) => {
            activitiesInserted.push(row);
            return { error: null };
          },
        };
      }
      if (table === "organization_memberships") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                in: async () => ({
                  data: [{ user_id: "admin-user-1" }],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      if (table === "notifications") {
        return {
          insert: async (rows: unknown[]) => {
            notificationsInserted.push(...rows);
            return { error: null };
          },
        };
      }
      return {};
    });

    const { POST } = await import("@/app/api/v1/crm/leads/route");
    const req = new NextRequest("http://localhost/api/v1/crm/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationSlug: "demo-academy",
        fullName: "Aarav Kulkarni",
        phone: "+919876543210",
        guardianName: "Rajesh Kulkarni",
        interestedCourse: "Arjuna JEE",
        targetExam: "JEE Main",
        currentClass: "Class 11",
        source: "website",
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      success: boolean;
      data: { lead: { tracking_code: string; stage: string } };
    };
    expect(json.success).toBe(true);
    expect(json.data.lead.stage).toBe("new");
    expect(json.data.lead.tracking_code).toMatch(/^ENQ-/);
    expect(activitiesInserted).toHaveLength(1);
    expect(notificationsInserted).toHaveLength(1);
  });
});
