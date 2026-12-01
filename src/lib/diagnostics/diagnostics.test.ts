import fs from "fs";
import path from "path";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next-intl/middleware", () => ({
  default: () => () => new Response("ok", { status: 200 }),
}));

const mockRpc = vi.fn();
const mockListBuckets = vi.fn();
const mockOrgsLimit = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    rpc: mockRpc,
    storage: {
      listBuckets: mockListBuckets,
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        limit: mockOrgsLimit,
        count: null,
        error: null,
      })),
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
    delete mutableEnv.NEXT_PUBLIC_SUPABASE_URL;
    delete mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete mutableEnv.SUPABASE_SERVICE_ROLE_KEY;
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

  it("returns not_configured with null unavailable counts when credentials are absent and never leaks env secrets", async () => {
    const { collectLocalDiagnostics } = await import(
      "@/lib/diagnostics/collector"
    );

    mutableEnv.NODE_ENV = "development";
    delete mutableEnv.NEXT_PUBLIC_SUPABASE_URL;
    delete mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    delete mutableEnv.SUPABASE_SERVICE_ROLE_KEY;

    const snapshot = await collectLocalDiagnostics();
    const serialized = JSON.stringify(snapshot);

    expect(snapshot.supabase.configured).toBe(false);
    expect(snapshot.supabase.overallStatus).toBe("not_configured");
    expect(snapshot.supabase.databaseStatus).toBe("not_configured");
    // Must NEVER display 0 when actual value is unavailable
    expect(snapshot.database.schemaCount).toBeNull();
    expect(snapshot.database.tableCount).toBeNull();
    expect(snapshot.migrations.appliedCount).toBeNull();
    expect(snapshot.migrations.pendingCount).toBeNull();
    expect(snapshot.storage.bucketCount).toBeNull();
    expect(snapshot.securityInspection.publicTablesCount).toBeNull();
    expect(snapshot.securityInspection.rlsCoveragePercent).toBeNull();
    expect(snapshot.migrations.files.length).toBeGreaterThanOrEqual(7);
    expect(serialized).not.toContain("SUPABASE_SERVICE_ROLE_KEY=");
  });

  it("distinguishes partially_configured when REST/Auth succeed but migrations & RPC are pending", async () => {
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
      vi.fn((input: string | URL) => {
        const url = String(input);
        if (url.endsWith("/rest/v1/")) {
          return Promise.resolve(
            new Response(JSON.stringify({ definitions: {}, paths: {} }), { status: 200 }),
          );
        }
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 }));
      }),
    );

    mockListBuckets.mockResolvedValue({ data: [], error: null });
    mockRpc.mockResolvedValue({
      data: null,
      error: {
        code: "PGRST202",
        message: "Could not find the function public.get_schema_diagnostics",
      },
    });
    mockOrgsLimit.mockResolvedValue({
      data: null,
      status: 404,
      error: {
        code: "PGRST205",
        message: "Could not find the table 'public.organizations' in the schema cache",
      },
    });

    const snapshot = await collectLocalDiagnostics();
    expect(snapshot.supabase.overallStatus).toBe("partially_configured");
    expect(snapshot.supabase.databaseStatus).toBe("partially_configured");
    expect(snapshot.supabase.authStatus).toBe("connected");
    expect(snapshot.supabase.storageStatus).toBe("connected");
    expect(snapshot.storage.bucketCount).toBe(0);
    expect(snapshot.database.openApiPublicTableCount).toBe(0);
    expect(snapshot.database.schemaCount).toBeNull();
    expect(snapshot.database.tableCount).toBeNull();
    expect(snapshot.migrations.appliedCount).toBeNull();
    expect(snapshot.securityInspection.publicTablesCount).toBeNull();
    expect(snapshot.storage.expectedBuckets.every((b) => b.exists === false)).toBe(true);
  });

  it("reports permission_denied when Supabase rejects service credentials (HTTP 401/403)", async () => {
    const { collectLocalDiagnostics } = await import(
      "@/lib/diagnostics/collector"
    );

    mutableEnv.NODE_ENV = "development";
    mutableEnv.NEXT_PUBLIC_SUPABASE_URL = "https://mockproj.supabase.co";
    mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-public-sample";
    mutableEnv.SUPABASE_SERVICE_ROLE_KEY = "invalid-secret-key";

    mockValidateEnvironment.mockReturnValue({
      supabasePublicReady: true,
      supabaseServerReady: true,
      paymentProvider: "manual",
      missingKeys: [],
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("Unauthorized", { status: 401 })),
    );

    mockListBuckets.mockResolvedValue({
      data: null,
      error: { message: "Invalid JWT / Unauthorized" },
    });
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "permission denied for function" },
    });

    const snapshot = await collectLocalDiagnostics();
    expect(snapshot.supabase.overallStatus).toBe("permission_denied");
    expect(snapshot.supabase.databaseStatus).toBe("permission_denied");
    expect(snapshot.supabase.authStatus).toBe("permission_denied");
    expect(snapshot.supabase.storageStatus).toBe("permission_denied");
    expect(snapshot.storage.bucketCount).toBeNull();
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

    expect(snapshot.supabase.overallStatus).toBe("connected");
    expect(snapshot.supabase.databaseStatus).toBe("connected");
    expect(snapshot.supabase.authStatus).toBe("connected");
    expect(snapshot.supabase.storageStatus).toBe("connected");
    expect(snapshot.database.metadataSource).toBe("rpc");
    expect(snapshot.database.schemaCount).toBe(1);
    expect(snapshot.database.tableCount).toBe(1);
    expect(snapshot.database.tables[0]?.name).toBe("students");
    expect(snapshot.statistics.counts.students).toBe(12);
    expect(snapshot.securityInspection.rlsCoveragePercent).toBe(100);
    expect(snapshot.securityInspection.rlsDisabledTables).toHaveLength(0);
    expect(snapshot.storage.buckets[0]?.public).toBe(false);
    // Ensure zero secrets or student PII leak
    expect(serialized).not.toContain("service-role-super-secret");
    expect(serialized).not.toContain("+91");
  });

  it("verifies all 53 tables in migrations 0001-0006 enable RLS and isolate answer keys & private buckets", () => {
    const migDir = path.join(process.cwd(), "supabase", "migrations");
    const files = fs
      .readdirSync(migDir)
      .filter((f) => f.endsWith(".sql"))
      .sort();

    expect(files).toHaveLength(7);

    const ddlSql = files
      .filter((f) => !f.includes("0007_"))
      .map((f) => fs.readFileSync(path.join(migDir, f), "utf8"))
      .join("\n");

    const createdTables = [...ddlSql.matchAll(/CREATE TABLE public\.([a-z0-9_]+)/g)].map(
      (m) => m[1],
    );
    const rlsTables = new Set(
      [...ddlSql.matchAll(/ALTER TABLE public\.([a-z0-9_]+) ENABLE ROW LEVEL SECURITY/g)].map(
        (m) => m[1],
      ),
    );

    expect(createdTables.length).toBe(53);
    for (const tbl of createdTables) {
      expect(rlsTables.has(tbl), `Missing ENABLE ROW LEVEL SECURITY for ${tbl}`).toBe(true);
    }

    // Answer keys policy must restrict strictly to staff roles and exclude student/parent
    const m0003 = fs.readFileSync(
      path.join(migDir, "202612010003_assessment_proctoring.sql"),
      "utf8",
    );
    expect(m0003).toMatch(
      /CREATE POLICY "question_answer_keys_staff_only"[\s\S]*ARRAY\['owner', 'admin', 'teacher'\]/,
    );

    // Private buckets must be created with public = false
    const m0001 = fs.readFileSync(
      path.join(migDir, "202612010001_core_tenancy_rbac.sql"),
      "utf8",
    );
    const m0005 = fs.readFileSync(
      path.join(migDir, "202612010005_manual_payments_branding_superadmin.sql"),
      "utf8",
    );
    expect(m0001).toContain("('proctoring-snapshots', 'proctoring-snapshots', false)");
    expect(m0001).toContain("('student-documents', 'student-documents', false)");
    expect(m0001).toContain("('fee-receipts', 'fee-receipts', false)");
    expect(m0005).toContain("('payment-proofs', 'payment-proofs', false)");
    expect(m0005).toContain("('branding-assets', 'branding-assets', true)");
  });

  it("validates supabase/ONE_CLICK_SETUP.sql parity, RBAC separation, storage policies, and SQL Editor compatibility", () => {
    const migDir = path.join(process.cwd(), "supabase", "migrations");
    const setupPath = path.join(process.cwd(), "supabase", "ONE_CLICK_SETUP.sql");
    expect(fs.existsSync(setupPath)).toBe(true);

    const setupSql = fs.readFileSync(setupPath, "utf8");
    const migTables = [
      ...fs
        .readdirSync(migDir)
        .filter((f) => f.endsWith(".sql") && !f.includes("0007_"))
        .map((f) => fs.readFileSync(path.join(migDir, f), "utf8"))
        .join("\n")
        .matchAll(/CREATE TABLE public\.([a-z0-9_]+)/g),
    ].map((m) => m[1]);

    const consolidatedTables = [
      ...setupSql.matchAll(/CREATE TABLE public\.([a-z0-9_]+)/g),
    ].map((m) => m[1]);
    const consolidatedRls = new Set(
      [
        ...setupSql.matchAll(
          /ALTER TABLE public\.([a-z0-9_]+) ENABLE ROW LEVEL SECURITY/g,
        ),
      ].map((m) => m[1]),
    );

    // Zero duplicate CREATE TABLE definitions & exact parity across all 53 tables
    expect(consolidatedTables).toHaveLength(53);
    expect(new Set(consolidatedTables).size).toBe(53);
    for (const tbl of migTables) {
      expect(consolidatedTables).toContain(tbl);
      expect(consolidatedRls.has(tbl), `Missing RLS enable on ${tbl}`).toBe(true);
    }

    // Required functions including 0007 diagnostics RPC
    for (const fn of [
      "set_updated_at",
      "is_super_admin",
      "is_org_member",
      "has_org_role",
      "is_linked_parent",
      "is_student_self",
      "storage_path_org_id",
      "get_schema_diagnostics",
    ]) {
      expect(setupSql).toContain(`FUNCTION public.${fn}(`);
    }

    // RBAC separation: governance-only policies MUST allow director but MUST NOT include management
    for (const pol of [
      "memberships_manage",
      "organizations_update",
      "org_branding_admin_write",
      "institute_payment_settings_admin_write",
      "fee_payments_admin_manage",
      "scholarship_awards_admin",
      "proctoring_events_staff_select",
      "proctoring_snapshots_staff_select",
      "audit_logs_select_admin",
    ]) {
      const match = setupSql.match(
        new RegExp(`CREATE POLICY "${pol}"[\\s\\S]*?;`),
      );
      expect(match, `Policy ${pol} must exist`).not.toBeNull();
      expect(match![0]).toContain("'director'");
      expect(match![0]).not.toContain("'management'");
    }

    // question_answer_keys strictly academic staff only
    const qakMatch = setupSql.match(
      /CREATE POLICY "question_answer_keys_staff_only"[\s\S]*?;/,
    );
    expect(qakMatch).not.toBeNull();
    expect(qakMatch![0]).toContain("'director'");
    expect(qakMatch![0]).toContain("'teacher'");
    expect(qakMatch![0]).not.toContain("'student'");
    expect(qakMatch![0]).not.toContain("'parent'");
    expect(qakMatch![0]).not.toContain("'management'");

    // Storage buckets & hardened policies (4 private, 1 public, plus student-documents insert)
    expect(setupSql).toContain("('proctoring-snapshots', 'proctoring-snapshots', false)");
    expect(setupSql).toContain("('student-documents', 'student-documents', false)");
    expect(setupSql).toContain("('fee-receipts', 'fee-receipts', false)");
    expect(setupSql).toContain("('payment-proofs', 'payment-proofs', false)");
    expect(setupSql).toContain("('branding-assets', 'branding-assets', true)");
    expect(setupSql).toContain('CREATE POLICY "student_documents_bucket_insert"');
    expect(setupSql).toContain('CREATE POLICY "student_documents_bucket_select"');

    // SQL Editor compatibility & honest migration tracking
    expect(setupSql).toContain("BEGIN;");
    expect(setupSql).toContain("COMMIT;");
    expect(setupSql).not.toMatch(/^\s*\\(i|echo|set|connect|dt|dn)\b/m);
    expect(setupSql).not.toMatch(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+CONCURRENTLY/i);
    expect(setupSql).not.toMatch(/INSERT\s+INTO\s+supabase_migrations\.schema_migrations/i);
    expect(setupSql).toContain("'database_setup_manifest'");
    expect(setupSql).toContain("matched_tables_with_rls");
    expect(setupSql).toContain("diagnostics_rpc_verified");
  });
});
