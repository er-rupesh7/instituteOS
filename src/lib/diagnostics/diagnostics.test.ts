import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next-intl/middleware", () => ({
  default: () => () => new Response("ok", { status: 200 }),
}));

const mockRpc = vi.fn();
const mockListBuckets = vi.fn();
const mockFromSelect = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    rpc: mockRpc,
    storage: {
      listBuckets: mockListBuckets,
    },
    from: vi.fn(() => ({
      select: mockFromSelect,
    })),
  })),
}));

const mockValidateEnvironment = vi.fn();
vi.mock("@/lib/env", () => ({
  validateEnvironment: () => mockValidateEnvironment(),
}));

const mockNotFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});

vi.mock("next/navigation", () => ({
  notFound: () => mockNotFound(),
}));

describe("local developer diagnostics & production security lockout", () => {
  const mutableEnv = process.env as Record<string, string | undefined>;
  const origNodeEnv = mutableEnv.NODE_ENV;
  const origUrl = mutableEnv.NEXT_PUBLIC_SUPABASE_URL;
  const origAnon = mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const origService = mutableEnv.SUPABASE_SERVICE_ROLE_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    mockValidateEnvironment.mockReturnValue({
      supabasePublicReady: false,
      supabaseServerReady: false,
      paymentProvider: "manual",
      missingKeys: [
        "NEXT_PUBLIC_SUPABASE_URL",
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "SUPABASE_SERVICE_ROLE_KEY",
      ],
    });
  });

  afterEach(() => {
    mutableEnv.NODE_ENV = origNodeEnv;
    mutableEnv.NEXT_PUBLIC_SUPABASE_URL = origUrl;
    mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = origAnon;
    mutableEnv.SUPABASE_SERVICE_ROLE_KEY = origService;
    vi.unstubAllGlobals();
  });

  it("allows diagnostics strictly when NODE_ENV === 'development'", async () => {
    const { isLocalDiagnosticsAllowed } = await import(
      "@/lib/diagnostics/collector"
    );

    mutableEnv.NODE_ENV = "development";
    expect(isLocalDiagnosticsAllowed()).toBe(true);

    mutableEnv.NODE_ENV = "production";
    expect(isLocalDiagnosticsAllowed()).toBe(false);

    mutableEnv.NODE_ENV = "test";
    expect(isLocalDiagnosticsAllowed()).toBe(false);
  });

  it("redacts connection strings, JWTs, and Bearer tokens from error messages", async () => {
    const { sanitizeErrorMessage } = await import(
      "@/lib/diagnostics/collector"
    );

    const raw =
      "Failed connecting postgres://postgres:supersecretpass@db.xyz.supabase.co:5432/postgres with Bearer secret_token_123 and eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signaturepart";
    const cleaned = sanitizeErrorMessage(raw);

    expect(cleaned).not.toContain("supersecretpass");
    expect(cleaned).not.toContain("secret_token_123");
    expect(cleaned).not.toContain("signaturepart");
    expect(cleaned).toContain("[REDACTED_CONNECTION_STRING]");
    expect(cleaned).toContain("Bearer [REDACTED]");
    expect(cleaned).toContain("[REDACTED_JWT]");
  });

  it("blocks /__local and /api/__local routes with HTTP 404 in middleware during production", async () => {
    const { middleware } = await import("@/middleware");
    mutableEnv.NODE_ENV = "production";

    const pageRes = await middleware(
      new NextRequest("http://localhost:3000/__local/diagnostics"),
    );
    expect(pageRes.status).toBe(404);

    const apiRes = await middleware(
      new NextRequest("http://localhost:3000/api/__local/diagnostics"),
    );
    expect(apiRes.status).toBe(404);

    mutableEnv.NODE_ENV = "development";
    const devPageRes = await middleware(
      new NextRequest("http://localhost:3000/__local/diagnostics"),
    );
    expect(devPageRes.status).toBe(200);
  });

  it("returns 404 from API handler & calls notFound() on page when NODE_ENV !== 'development'", async () => {
    const { GET } = await import("@/app/api/%5F%5Flocal/diagnostics/route");
    const { default: LocalDiagnosticsPage } = await import(
      "@/app/%5F%5Flocal/diagnostics/page"
    );

    mutableEnv.NODE_ENV = "production";
    const prodRes = await GET();
    expect(prodRes.status).toBe(404);

    await expect(LocalDiagnosticsPage()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(mockNotFound).toHaveBeenCalledTimes(1);

    mutableEnv.NODE_ENV = "development";
    const devRes = await GET();
    expect(devRes.status).toBe(200);
    const json = (await devRes.json()) as {
      success: boolean;
      data: { supabase: { databaseStatus: string } };
    };
    expect(json.success).toBe(true);
    expect(json.data.supabase.databaseStatus).toBe("not_configured");
  });

  it("handles missing Supabase credentials safely and never leaks env secret values", async () => {
    const { collectLocalDiagnostics } = await import(
      "@/lib/diagnostics/collector"
    );

    mutableEnv.NODE_ENV = "development";
    mutableEnv.NEXT_PUBLIC_SUPABASE_URL = "https://mockproj.supabase.co";
    mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-secret-sample-xyz";
    mutableEnv.SUPABASE_SERVICE_ROLE_KEY = "service-role-secret-sample-999";

    const snapshot = await collectLocalDiagnostics();
    const serialized = JSON.stringify(snapshot);

    expect(snapshot.supabase.configured).toBe(false);
    expect(snapshot.supabase.databaseStatus).toBe("not_configured");
    expect(snapshot.migrations.files.length).toBeGreaterThanOrEqual(7);
    expect(serialized).not.toContain("anon-secret-sample-xyz");
    expect(serialized).not.toContain("service-role-secret-sample-999");
  });

  it("returns structured schema hierarchy and aggregate stats without private student PII when connected", async () => {
    const { collectLocalDiagnostics } = await import(
      "@/lib/diagnostics/collector"
    );

    mutableEnv.NODE_ENV = "development";
    mutableEnv.NEXT_PUBLIC_SUPABASE_URL = "https://mockproj.supabase.co";
    mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-public-sample";
    mutableEnv.SUPABASE_SERVICE_ROLE_KEY = "service-role-super-secret";

    mockValidateEnvironment.mockReturnValue({
      supabasePublicReady: true,
      supabaseServerReady: true,
      paymentProvider: "manual",
      missingKeys: [],
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 })),
    );

    mockListBuckets.mockResolvedValue({
      data: [
        { id: "payment-proofs", name: "payment-proofs", public: false, created_at: "2026-12-01T00:00:00Z" },
      ],
      error: null,
    });

    mockRpc.mockResolvedValue({
      data: {
        databaseName: "postgres",
        serverVersion: "PostgreSQL 15.8",
        schemas: ["public"],
        tables: [
          {
            schema: "public",
            name: "students",
            rlsEnabled: true,
            rlsForced: false,
            estimatedRows: 12,
            hasOrgId: true,
            hasOrgIndex: true,
            columns: [
              { name: "id", dataType: "uuid", isNullable: false, isPrimaryKey: true },
              { name: "organization_id", dataType: "uuid", isNullable: false, isPrimaryKey: false },
            ],
            foreignKeys: [
              { column: "organization_id", refSchema: "public", refTable: "organizations", refColumn: "id" },
            ],
            indexes: [
              { name: "idx_students_org", isUnique: false, isPrimary: false },
            ],
            policies: [
              { name: "students_select", command: "SELECT", permissive: true },
            ],
          },
        ],
        views: [],
        functions: [
          { schema: "public", name: "get_schema_diagnostics", resultType: "jsonb" },
        ],
        appliedMigrations: [
          "202612010001",
          "202612010007",
        ],
        seedDemoAcademyPresent: false,
        aggregateCounts: {
          organizations: 1,
          profiles: 4,
          students: 12,
          guardians: 10,
          teachers: 3,
          employees: 2,
          batches: 2,
          tests: 1,
          questions: 25,
          attendanceRecords: 0,
          feeInvoices: 5,
          paymentClaims: 2,
        },
      },
      error: null,
    });

    const snapshot = await collectLocalDiagnostics();
    const serialized = JSON.stringify(snapshot);

    expect(snapshot.supabase.databaseStatus).toBe("connected");
    expect(snapshot.supabase.authStatus).toBe("healthy");
    expect(snapshot.supabase.storageStatus).toBe("connected");
    expect(snapshot.database.metadataSource).toBe("rpc");
    expect(snapshot.database.tables[0]?.name).toBe("students");
    expect(snapshot.statistics.counts.students).toBe(12);
    expect(snapshot.securityInspection.rlsDisabledTables).toHaveLength(0);
    expect(snapshot.storage.buckets[0]?.public).toBe(false);
    // Ensure zero secrets or student PII leak
    expect(serialized).not.toContain("service-role-super-secret");
    expect(serialized).not.toContain("+91");
  });
});
