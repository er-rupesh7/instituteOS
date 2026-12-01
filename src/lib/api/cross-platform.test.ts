import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockGetUser = vi.fn();
const mockGetSession = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: {
      getUser: mockGetUser,
    },
  }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

vi.mock("@/lib/supabase/browser", () => ({
  isSupabaseConfigured: () => true,
  createSupabaseBrowserClient: () => ({
    auth: {
      getSession: mockGetSession,
    },
  }),
}));

describe("Cross-Platform Auth (Bearer JWT + Cookie), API Client & Native Capabilities", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://demo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "a".repeat(30));
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "b".repeat(30));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("extracts Bearer tokens and validates tenant context from Authorization header", async () => {
    const { extractBearerToken } = await import("@/lib/auth/session");
    const { resolveTenantContext } = await import("@/lib/auth/tenant");

    const req = new NextRequest("https://app.instituteos.in/api/v1/branding", {
      headers: {
        authorization: "Bearer jwt-mobile-token-123",
        "x-organization-id": "11111111-1111-4111-8111-111111111111",
      },
    });

    expect(extractBearerToken(req)).toBe("jwt-mobile-token-123");

    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-stu-1", email: "stu@inst.in" } },
      error: null,
    });
    mockAdminFrom.mockReturnValue({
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
                  slug: "apex",
                  status: "active",
                },
              },
            ],
            error: null,
          }),
        }),
      }),
    });

    const ctx = await resolveTenantContext(req, "attempt:take");
    expect(mockGetUser).toHaveBeenCalledWith("jwt-mobile-token-123");
    expect(ctx.organizationId).toBe("11111111-1111-4111-8111-111111111111");
    expect(ctx.role).toBe("student");
  });

  it("supports Bearer JWT for Super Admin context and rejects non-super-admin users", async () => {
    const { resolveSuperAdminContext } = await import("@/lib/auth/super-admin");

    const req = new NextRequest("https://app.instituteos.in/api/v1/super-admin/overview", {
      headers: { authorization: "Bearer sa-token-xyz" },
    });

    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-sa-1", email: "founder@platform.in" } },
      error: null,
    });
    mockAdminFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { user_id: "user-sa-1", email: "founder@platform.in", is_active: true },
              error: null,
            }),
          }),
        }),
      }),
    });

    const sa = await resolveSuperAdminContext(req);
    expect(mockGetUser).toHaveBeenCalledWith("sa-token-xyz");
    expect(sa.userId).toBe("user-sa-1");
  });

  it("resolves GET /api/v1/auth/me with Bearer token and blocks mismatched orgSlug", async () => {
    const { GET } = await import("@/app/api/v1/auth/me/route");

    mockGetUser.mockResolvedValue({
      data: { user: { id: "user-parent-1", phone: "+919800000002" } },
      error: null,
    });

    mockAdminFrom.mockImplementation((table: string) => {
      if (table === "platform_admins") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              limit: async () => ({
                data: [
                  {
                    organization_id: "org-1",
                    role: "parent",
                    organizations: {
                      id: "org-1",
                      slug: "apex-pune",
                      name: "Apex Pune",
                      status: "active",
                    },
                  },
                ],
                error: null,
              }),
            }),
          }),
        }),
      };
    });

    const validReq = new NextRequest(
      "https://app.instituteos.in/api/v1/auth/me?orgSlug=apex-pune",
      { headers: { authorization: "Bearer parent-jwt-1" } },
    );
    const okRes = await GET(validReq);
    expect(okRes.status).toBe(200);
    const okJson = (await okRes.json()) as {
      success: boolean;
      data: { role: string; redirectPath: string; organizationSlug: string };
    };
    expect(okJson.data.role).toBe("parent");
    expect(okJson.data.redirectPath).toBe("/parent");
    expect(okJson.data.organizationSlug).toBe("apex-pune");

    const wrongOrgReq = new NextRequest(
      "https://app.instituteos.in/api/v1/auth/me?orgSlug=other-academy",
      { headers: { authorization: "Bearer parent-jwt-1" } },
    );
    const forbiddenRes = await GET(wrongOrgReq);
    expect(forbiddenRes.status).toBe(403);
  });

  it("resolves relative vs HTTPS API base URLs and attaches Bearer tokens for cross-origin mobile calls", async () => {
    const { apiRequest, resolveApiUrl } = await import("@/lib/api/client");

    expect(resolveApiUrl("/api/v1/health", "")).toBe("/api/v1/health");
    expect(
      resolveApiUrl("api/v1/health", "https://api.apexacademy.in/"),
    ).toBe("https://api.apexacademy.in/api/v1/health");

    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "https://api.apexacademy.in");
    mockGetSession.mockResolvedValue({
      data: { session: { access_token: "cap-access-token" } },
    });

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ success: true, data: { ping: "pong" }, error: null }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiRequest<{ ping: string }>("/api/v1/health", {
      organizationId: "org-1",
    });

    expect(result.ok).toBe(true);
    expect(result.data?.ping).toBe("pong");
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("https://api.apexacademy.in/api/v1/health");
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer cap-access-token",
    );
    expect((init.headers as Record<string, string>)["x-organization-id"]).toBe(
      "org-1",
    );
  });

  it("detects web vs Capacitor runtime cleanly and isolates restricted storage errors", async () => {
    const {
      detectRuntimePlatform,
      isNativeCapacitor,
      openExternalDocument,
      storageAdapter,
    } = await import("@/lib/native/capabilities");

    expect(detectRuntimePlatform()).toBe("web");
    expect(isNativeCapacitor()).toBe(false);

    const browserOpen = vi.fn().mockResolvedValue(undefined);
    (globalThis as Record<string, unknown>).Capacitor = {
      getPlatform: () => "android",
      Plugins: { Browser: { open: browserOpen } },
    };

    expect(detectRuntimePlatform()).toBe("capacitor-android");
    expect(isNativeCapacitor()).toBe(true);

    await openExternalDocument("https://storage.example/signed-proof");
    expect(browserOpen).toHaveBeenCalledWith({
      url: "https://storage.example/signed-proof",
    });

    delete (globalThis as Record<string, unknown>).Capacitor;

    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(storageAdapter.setItem("k", "v")).toBe(false);
    spy.mockRestore();
  });
});
