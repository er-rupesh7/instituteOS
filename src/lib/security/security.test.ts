import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasPermission } from "@/lib/auth/rbac";
import { checkRateLimit, clearRateLimitBucketsForTest } from "./rate-limit";
import { validateEnvironment } from "@/lib/env";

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
    storage: {
      from: () => ({
        createSignedUrl: async (path: string) => ({
          data: { signedUrl: `https://signed.example/${path}` },
          error: null,
        }),
      }),
    },
  }),
}));

describe("RBAC, Tenant Isolation, Super Admin Separation & Env Validation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearRateLimitBucketsForTest();
  });

  it("strictly separates Super Admin from Institute Admin and Student/Parent roles", () => {
    expect(hasPermission("super_admin", "platform:manage")).toBe(true);
    expect(hasPermission("owner", "platform:manage")).toBe(false);
    expect(hasPermission("admin", "platform:manage")).toBe(false);

    expect(hasPermission("student", "attempt:take")).toBe(true);
    expect(hasPermission("student", "payments:submit")).toBe(true);
    expect(hasPermission("student", "payments:verify")).toBe(false);
    expect(hasPermission("parent", "payments:submit")).toBe(true);
    expect(hasPermission("parent", "payments:verify")).toBe(false);

    expect(hasPermission("owner", "payments:verify")).toBe(true);
    expect(hasPermission("admin", "payments:verify")).toBe(true);
  });

  it("denies institute admin from calling Super Admin context", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-inst-owner", email: "owner@inst.in" } },
      error: null,
    });
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    });

    const { resolveSuperAdminContext } = await import("@/lib/auth/super-admin");
    await expect(resolveSuperAdminContext()).rejects.toMatchObject({
      code: "SUPER_ADMIN_REQUIRED",
      status: 403,
    });
  });

  it("denies cross-institute access when user requests an organization they do not belong to", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-org-a", email: "admin@orga.in" } },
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

    const { resolveTenantContext } = await import("@/lib/auth/tenant");
    const req = new NextRequest("http://localhost/api/v1/payments/manual", {
      headers: {
        "x-organization-id": "22222222-2222-4222-8222-222222222222",
      },
    });

    await expect(resolveTenantContext(req)).rejects.toMatchObject({
      code: "TENANT_MISMATCH",
      status: 403,
    });
  });

  it("blocks cross-tenant and unauthorized access to private payment proof signed URLs", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://abc.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "a".repeat(30);
    process.env.SUPABASE_SERVICE_ROLE_KEY = "b".repeat(30);

    mockGetUser.mockResolvedValue({
      data: { user: { id: "student-1", email: null } },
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
                    role: "student",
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
        };
      }
      // fee_payments lookup returns null (student-1 did not submit this proof)
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
        }),
      };
    });

    const { GET } = await import("@/app/api/v1/payments/proof-upload-url/route");

    // Cross-institute storage path denied
    const crossOrgReq = new NextRequest(
      "http://localhost/api/v1/payments/proof-upload-url?path=22222222-2222-4222-8222-222222222222/inv/proof.png",
    );
    const crossRes = await GET(crossOrgReq);
    expect(crossRes.status).toBe(403);

    // Another student's proof inside same org denied
    const otherStudentReq = new NextRequest(
      "http://localhost/api/v1/payments/proof-upload-url?path=11111111-1111-4111-8111-111111111111/inv/other.png",
    );
    const otherRes = await GET(otherStudentReq);
    expect(otherRes.status).toBe(403);
  });

  it("validates environment variables and detects missing or placeholder Supabase keys", () => {
    const missing = validateEnvironment({});
    expect(missing.supabasePublicReady).toBe(false);
    expect(missing.supabaseServerReady).toBe(false);
    expect(missing.missingKeys).toContain("NEXT_PUBLIC_SUPABASE_URL");

    const placeholder = validateEnvironment({
      NEXT_PUBLIC_SUPABASE_URL: "https://your-project-ref.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "your-supabase-anon-key",
      SUPABASE_SERVICE_ROLE_KEY: "your-supabase-service-role-key",
    });
    expect(placeholder.supabasePublicReady).toBe(false);
    expect(placeholder.supabaseServerReady).toBe(false);

    const ready = validateEnvironment({
      NEXT_PUBLIC_SUPABASE_URL: "https://demo123.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "x".repeat(32),
      SUPABASE_SERVICE_ROLE_KEY: "y".repeat(32),
    });
    expect(ready.supabasePublicReady).toBe(true);
    expect(ready.supabaseServerReady).toBe(true);
    expect(ready.paymentProvider).toBe("manual");
  });

  it("enforces sliding-window rate limits", () => {
    const key = "otp:+919876543210";
    expect(checkRateLimit(key, 2, 60_000, 1000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, 2000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, 3000).allowed).toBe(false);
    expect(checkRateLimit(key, 2, 60_000, 62_000).allowed).toBe(true);
  });
});
