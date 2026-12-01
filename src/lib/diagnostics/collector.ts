import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { validateEnvironment } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type DiagnosticServiceStatus =
  | "connected"
  | "not_configured"
  | "partially_configured"
  | "disconnected"
  | "permission_denied"
  | "unknown";

export interface DiagnosticColumnInfo {
  name: string;
  dataType: string;
  isNullable: boolean;
  isPrimaryKey: boolean;
}

export interface DiagnosticForeignKeyInfo {
  column: string;
  refSchema: string;
  refTable: string;
  refColumn: string;
}

export interface DiagnosticIndexInfo {
  name: string;
  isUnique: boolean;
  isPrimary: boolean;
}

export interface DiagnosticPolicyInfo {
  name: string;
  command: string;
  permissive: boolean;
}

export interface DiagnosticTableInfo {
  schema: string;
  name: string;
  rlsEnabled: boolean;
  rlsForced: boolean;
  estimatedRows: number;
  hasOrgId: boolean;
  hasOrgIndex: boolean;
  columns: DiagnosticColumnInfo[];
  foreignKeys: DiagnosticForeignKeyInfo[];
  indexes: DiagnosticIndexInfo[];
  policies: DiagnosticPolicyInfo[];
}

export interface DiagnosticBucketInfo {
  id: string;
  name: string;
  public: boolean;
  createdAt: string | null;
}

export interface ExpectedBucketCheck {
  name: string;
  expectedPublic: boolean;
  exists: boolean | null;
  actualPublic: boolean | null;
}

export interface LocalDiagnosticsSnapshot {
  checkedAt: string;
  application: {
    environment: string;
    version: string;
    gitBranch: string | null;
    gitCommit: string | null;
    nextServerStatus: "running";
    apiHealth: "ok";
    buildIdPresent: boolean;
    configValidation: {
      supabasePublicReady: boolean;
      supabaseServerReady: boolean;
      paymentProvider: string;
      missingKeys: string[];
    };
  };
  supabase: {
    configured: boolean;
    configSource: "local_env" | "unconfigured";
    cliLinked: boolean;
    overallStatus: DiagnosticServiceStatus;
    databaseStatus: DiagnosticServiceStatus;
    authStatus: DiagnosticServiceStatus;
    storageStatus: DiagnosticServiceStatus;
    realtimeStatus: DiagnosticServiceStatus;
    lastError: string | null;
  };
  database: {
    databaseName: string | null;
    serverVersion: string | null;
    schemaCount: number | null;
    tableCount: number | null;
    openApiPublicTableCount: number | null;
    schemas: string[];
    tables: DiagnosticTableInfo[];
    views: { schema: string; name: string }[];
    functions: { schema: string; name: string; resultType: string }[];
    metadataSource: "rpc" | "openapi_only" | "unavailable";
  };
  statistics: {
    available: boolean;
    counts: Record<string, number | null>;
  };
  migrations: {
    setupMethod:
      | "cli_tracked"
      | "consolidated_one_click_setup"
      | "manual_or_unverified"
      | "unavailable";
    totalFiles: number;
    files: string[];
    appliedVersions: string[] | null;
    appliedCount: number | null;
    pendingFiles: string[] | null;
    pendingCount: number | null;
    seedStatus: "seeded" | "not_seeded" | "unknown";
    error: string | null;
  };
  storage: {
    status: DiagnosticServiceStatus;
    connected: boolean;
    bucketCount: number | null;
    buckets: DiagnosticBucketInfo[];
    expectedBuckets: ExpectedBucketCheck[];
    error: string | null;
  };
  securityInspection: {
    available: boolean;
    organizationCount: number | null;
    publicTablesCount: number | null;
    tablesWithOrgIdCount: number | null;
    rlsEnabledCount: number | null;
    rlsCoveragePercent: number | null;
    rlsDisabledTables: string[] | null;
    missingTenantPolicyWarnings: string[] | null;
    missingOrgIndexWarnings: string[] | null;
  };
}

const EXPECTED_BUCKETS: { name: string; expectedPublic: boolean }[] = [
  { name: "proctoring-snapshots", expectedPublic: false },
  { name: "student-documents", expectedPublic: false },
  { name: "fee-receipts", expectedPublic: false },
  { name: "payment-proofs", expectedPublic: false },
  { name: "branding-assets", expectedPublic: true },
];

export function isLocalDiagnosticsAllowed(): boolean {
  return process.env.NODE_ENV === "development";
}

export function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[REDACTED_CONNECTION_STRING]")
    .replace(
      /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,
      "[REDACTED_JWT]",
    )
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
}

function isPermissionDeniedError(
  status: number | null | undefined,
  code: string | null | undefined,
  message: string | null | undefined,
): boolean {
  if (status === 401 || status === 403) return true;
  if (code === "42501" || code === "PGRST301") return true;
  if (!message) return false;
  return /permission denied|unauthorized|forbidden|invalid api key|invalid jwt/i.test(
    message,
  );
}

function readPackageVersion(): string {
  try {
    const pkgPath = path.join(process.cwd(), "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
      version?: string;
    };
    return pkg.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function readGitMetadata(): { branch: string | null; commit: string | null } {
  try {
    const branch = execSync("git rev-parse --abbrev-ref HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 1500,
    })
      .toString()
      .trim();
    const commit = execSync("git rev-parse --short HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 1500,
    })
      .toString()
      .trim();
    return { branch: branch || null, commit: commit || null };
  } catch {
    return { branch: null, commit: null };
  }
}

function listLocalMigrationFiles(): string[] {
  try {
    const dir = path.join(process.cwd(), "supabase", "migrations");
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort();
  } catch {
    return [];
  }
}

function checkExpectedBuckets(
  buckets: DiagnosticBucketInfo[] | null,
): ExpectedBucketCheck[] {
  return EXPECTED_BUCKETS.map((exp) => {
    if (buckets === null) {
      return {
        name: exp.name,
        expectedPublic: exp.expectedPublic,
        exists: null,
        actualPublic: null,
      };
    }
    const found = buckets.find((b) => b.name === exp.name);
    return {
      name: exp.name,
      expectedPublic: exp.expectedPublic,
      exists: Boolean(found),
      actualPublic: found ? found.public : null,
    };
  });
}

export async function collectLocalDiagnostics(): Promise<LocalDiagnosticsSnapshot> {
  const checkedAt = new Date().toISOString();
  const env = validateEnvironment();
  const git = readGitMetadata();
  const migrationFiles = listLocalMigrationFiles();
  const buildIdPresent = fs.existsSync(
    path.join(process.cwd(), ".next", "BUILD_ID"),
  );
  const cliLinked =
    fs.existsSync(path.join(process.cwd(), "supabase", "config.toml")) ||
    fs.existsSync(path.join(process.cwd(), "supabase", ".temp"));

  const hasAnySupabaseVar = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  const emptyCounts: Record<string, number | null> = {
    organizations: null,
    profiles: null,
    students: null,
    guardians: null,
    teachers: null,
    employees: null,
    batches: null,
    tests: null,
    questions: null,
    attendanceRecords: null,
    feeInvoices: null,
    paymentClaims: null,
  };

  if (!env.supabaseServerReady) {
    const configState: DiagnosticServiceStatus = hasAnySupabaseVar
      ? "partially_configured"
      : "not_configured";

    return {
      checkedAt,
      application: {
        environment: process.env.NODE_ENV ?? "unknown",
        version: readPackageVersion(),
        gitBranch: git.branch,
        gitCommit: git.commit,
        nextServerStatus: "running",
        apiHealth: "ok",
        buildIdPresent,
        configValidation: {
          supabasePublicReady: env.supabasePublicReady,
          supabaseServerReady: env.supabaseServerReady,
          paymentProvider: env.paymentProvider,
          missingKeys: env.missingKeys,
        },
      },
      supabase: {
        configured: hasAnySupabaseVar,
        configSource: hasAnySupabaseVar ? "local_env" : "unconfigured",
        cliLinked,
        overallStatus: configState,
        databaseStatus: configState,
        authStatus: configState,
        storageStatus: configState,
        realtimeStatus: configState,
        lastError: hasAnySupabaseVar
          ? `Supabase is partially configured. Missing keys: ${env.missingKeys.join(", ")}.`
          : "Supabase credentials are not configured in .env.local.",
      },
      database: {
        databaseName: null,
        serverVersion: null,
        schemaCount: null,
        tableCount: null,
        openApiPublicTableCount: null,
        schemas: [],
        tables: [],
        views: [],
        functions: [],
        metadataSource: "unavailable",
      },
      statistics: {
        available: false,
        counts: emptyCounts,
      },
      migrations: {
        setupMethod: "unavailable",
        totalFiles: migrationFiles.length,
        files: migrationFiles,
        appliedVersions: null,
        appliedCount: null,
        pendingFiles: null,
        pendingCount: null,
        seedStatus: "unknown",
        error: null,
      },
      storage: {
        status: configState,
        connected: false,
        bucketCount: null,
        buckets: [],
        expectedBuckets: checkExpectedBuckets(null),
        error: "Supabase server credentials are not fully configured.",
      },
      securityInspection: {
        available: false,
        organizationCount: null,
        publicTablesCount: null,
        tablesWithOrgIdCount: null,
        rlsEnabledCount: null,
        rlsCoveragePercent: null,
        rlsDisabledTables: null,
        missingTenantPolicyWarnings: null,
        missingOrgIndexWarnings: null,
      },
    };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const admin = createSupabaseAdminClient();

  let authStatus: DiagnosticServiceStatus = "disconnected";
  let realtimeStatus: DiagnosticServiceStatus = "unknown";
  let storageStatus: DiagnosticServiceStatus = "disconnected";
  let storageConnected = false;
  let storageError: string | null = null;
  let buckets: DiagnosticBucketInfo[] = [];
  let bucketCount: number | null = null;

  try {
    const authRes = await fetch(`${supabaseUrl}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(4000),
    });
    if (authRes.ok) {
      authStatus = "connected";
    } else if (authRes.status === 401 || authRes.status === 403) {
      authStatus = "permission_denied";
    } else {
      authStatus = "disconnected";
    }
  } catch {
    authStatus = "disconnected";
  }

  try {
    const rtRes = await fetch(
      `${supabaseUrl}/realtime/v1/api/tenants/realtime-dev/health`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        signal: AbortSignal.timeout(3000),
      },
    );
    if (rtRes.ok) {
      realtimeStatus = "connected";
    } else if (rtRes.status === 401 || rtRes.status === 403) {
      realtimeStatus = "permission_denied";
    } else {
      realtimeStatus = "unknown";
    }
  } catch {
    realtimeStatus = "disconnected";
  }

  try {
    const { data: bucketList, error: bErr } = await admin.storage.listBuckets();
    if (bErr) {
      storageError = sanitizeErrorMessage(bErr.message);
      storageStatus = isPermissionDeniedError(null, null, bErr.message)
        ? "permission_denied"
        : "disconnected";
    } else {
      storageConnected = true;
      storageStatus = "connected";
      buckets = (bucketList ?? []).map((b) => ({
        id: b.id,
        name: b.name,
        public: Boolean(b.public),
        createdAt: b.created_at ?? null,
      }));
      bucketCount = buckets.length;
    }
  } catch (err) {
    storageError = sanitizeErrorMessage(
      err instanceof Error ? err.message : "Storage check failed",
    );
    storageStatus = "disconnected";
  }

  // Call least-privileged read-only schema diagnostics RPC
  const { data: rpcData, error: rpcErr } = await admin.rpc(
    "get_schema_diagnostics",
  );

  if (rpcErr || !rpcData) {
    const sanitizedRpcErr = sanitizeErrorMessage(
      rpcErr?.message ?? "Diagnostic RPC unavailable",
    );
    const rpcDenied = isPermissionDeniedError(
      null,
      rpcErr?.code,
      rpcErr?.message,
    );

    // Probe PostgREST OpenAPI spec (reveals public tables in schema cache) and organisations GET (not HEAD)
    let openApiTableCount: number | null = null;
    let restStatus: DiagnosticServiceStatus = rpcDenied
      ? "permission_denied"
      : "unknown";
    let orgCount: number | null = null;

    if (!rpcDenied) {
      try {
        const openApiRes = await fetch(`${supabaseUrl}/rest/v1/`, {
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            Accept: "application/openapi+json",
          },
          signal: AbortSignal.timeout(4000),
        });

        if (openApiRes.ok) {
          const spec = (await openApiRes.json()) as {
            definitions?: Record<string, unknown>;
          };
          const defs = Object.keys(spec.definitions ?? {});
          openApiTableCount = defs.length;

          // Non-HEAD select accurately detects PGRST205 missing table vs permission denied
          const orgRes = await admin.from("organizations").select("id").limit(1);
          if (!orgRes.error) {
            const cntRes = await admin
              .from("organizations")
              .select("id", { count: "exact", head: true });
            orgCount = typeof cntRes.count === "number" ? cntRes.count : null;
            restStatus = "partially_configured";
          } else if (
            isPermissionDeniedError(
              orgRes.status,
              orgRes.error.code,
              orgRes.error.message,
            )
          ) {
            restStatus = "permission_denied";
          } else {
            restStatus = "partially_configured";
          }
        } else if (openApiRes.status === 401 || openApiRes.status === 403) {
          restStatus = "permission_denied";
        } else {
          restStatus = "disconnected";
        }
      } catch {
        restStatus = "disconnected";
      }
    }

    const overallStatus: DiagnosticServiceStatus =
      restStatus === "permission_denied" || storageStatus === "permission_denied"
        ? "permission_denied"
        : restStatus === "disconnected" &&
            authStatus === "disconnected" &&
            storageStatus === "disconnected"
          ? "disconnected"
          : restStatus === "partially_configured"
            ? "partially_configured"
            : restStatus;

    const statusDetail =
      restStatus === "permission_denied"
        ? `Permission denied while inspecting database metadata (${sanitizedRpcErr}).`
        : restStatus === "disconnected"
          ? `Unable to reach Supabase REST / PostgreSQL endpoint (${sanitizedRpcErr}).`
          : openApiTableCount === 0
            ? `Supabase API & Auth are reachable, but public schema has 0 exposed tables and diagnostic RPC is missing (${sanitizedRpcErr}). Apply SQL migrations 0001–0007.`
            : `Connected to Supabase, but diagnostic metadata RPC is pending (${sanitizedRpcErr}). Apply migration 202612010007_local_diagnostics_rpc.sql.`;

    return {
      checkedAt,
      application: {
        environment: process.env.NODE_ENV ?? "unknown",
        version: readPackageVersion(),
        gitBranch: git.branch,
        gitCommit: git.commit,
        nextServerStatus: "running",
        apiHealth: "ok",
        buildIdPresent,
        configValidation: {
          supabasePublicReady: env.supabasePublicReady,
          supabaseServerReady: env.supabaseServerReady,
          paymentProvider: env.paymentProvider,
          missingKeys: env.missingKeys,
        },
      },
      supabase: {
        configured: true,
        configSource: "local_env",
        cliLinked,
        overallStatus,
        databaseStatus: restStatus,
        authStatus,
        storageStatus,
        realtimeStatus,
        lastError: statusDetail,
      },
      database: {
        databaseName: null,
        serverVersion: null,
        schemaCount: null,
        tableCount: null,
        openApiPublicTableCount: openApiTableCount,
        schemas: [],
        tables: [],
        views: [],
        functions: [],
        metadataSource:
          openApiTableCount !== null ? "openapi_only" : "unavailable",
      },
      statistics: {
        available: false,
        counts: {
          ...emptyCounts,
          organizations: orgCount,
        },
      },
      migrations: {
        setupMethod: "unavailable",
        totalFiles: migrationFiles.length,
        files: migrationFiles,
        appliedVersions: null,
        appliedCount: null,
        pendingFiles: null,
        pendingCount: null,
        seedStatus: "unknown",
        error: sanitizedRpcErr,
      },
      storage: {
        status: storageStatus,
        connected: storageConnected,
        bucketCount,
        buckets,
        expectedBuckets: checkExpectedBuckets(
          storageConnected ? buckets : null,
        ),
        error: storageError,
      },
      securityInspection: {
        available: false,
        organizationCount: orgCount,
        publicTablesCount: null,
        tablesWithOrgIdCount: null,
        rlsEnabledCount: null,
        rlsCoveragePercent: null,
        rlsDisabledTables: null,
        missingTenantPolicyWarnings: null,
        missingOrgIndexWarnings: null,
      },
    };
  }

  const parsed = rpcData as {
    databaseName: string;
    serverVersion: string;
    schemas: string[];
    tables: DiagnosticTableInfo[];
    views: { schema: string; name: string }[];
    functions: { schema: string; name: string; resultType: string }[];
    appliedMigrations: string[];
    aggregateCounts: Record<string, number | null>;
    seedDemoAcademyPresent: boolean;
  };

  const appliedVersions = parsed.appliedMigrations ?? [];
  const appliedSet = new Set(appliedVersions);
  const pendingFiles = migrationFiles.filter((file) => {
    const versionPrefix = file.split("_")[0] ?? "";
    return !appliedSet.has(versionPrefix);
  });

  let setupMethod:
    | "cli_tracked"
    | "consolidated_one_click_setup"
    | "manual_or_unverified" =
    appliedVersions.length > 0 ? "cli_tracked" : "manual_or_unverified";

  if (appliedVersions.length === 0) {
    try {
      const settingsQuery = admin
        .from("platform_settings")
        .select("value_json") as unknown as {
        eq?: (col: string, val: string) => { maybeSingle?: () => Promise<{ data?: { value_json?: { setup_method?: string } } | null }> };
      };
      const manifestRes = await settingsQuery
        .eq?.("key", "database_setup_manifest")
        .maybeSingle?.();
      if (
        manifestRes?.data?.value_json?.setup_method ===
        "consolidated_one_click_setup"
      ) {
        setupMethod = "consolidated_one_click_setup";
      }
    } catch {
      // Keep manual_or_unverified if manifest query is absent
    }
  }

  const schemas = parsed.schemas ?? [];
  const allTables = parsed.tables ?? [];
  const publicTables = allTables.filter((t) => t.schema === "public");
  const tablesWithOrgId = publicTables.filter((t) => t.hasOrgId);
  const rlsEnabledTables = publicTables.filter((t) => t.rlsEnabled);
  const rlsDisabledTables = publicTables
    .filter((t) => !t.rlsEnabled)
    .map((t) => t.name);

  const missingTenantPolicyWarnings = tablesWithOrgId
    .filter((t) => !t.rlsEnabled || t.policies.length === 0)
    .map((t) => t.name);

  const missingOrgIndexWarnings = tablesWithOrgId
    .filter((t) => !t.hasOrgIndex)
    .map((t) => t.name);

  const rlsCoveragePercent =
    publicTables.length > 0
      ? Math.round((rlsEnabledTables.length / publicTables.length) * 100)
      : null;

  const overallStatus: DiagnosticServiceStatus =
    storageStatus === "permission_denied" || authStatus === "permission_denied"
      ? "permission_denied"
      : storageConnected && authStatus === "connected"
        ? "connected"
        : "partially_configured";

  return {
    checkedAt,
    application: {
      environment: process.env.NODE_ENV ?? "unknown",
      version: readPackageVersion(),
      gitBranch: git.branch,
      gitCommit: git.commit,
      nextServerStatus: "running",
      apiHealth: "ok",
      buildIdPresent,
      configValidation: {
        supabasePublicReady: env.supabasePublicReady,
        supabaseServerReady: env.supabaseServerReady,
        paymentProvider: env.paymentProvider,
        missingKeys: env.missingKeys,
      },
    },
    supabase: {
      configured: true,
      configSource: "local_env",
      cliLinked,
      overallStatus,
      databaseStatus: "connected",
      authStatus,
      storageStatus,
      realtimeStatus,
      lastError: storageError,
    },
    database: {
      databaseName: parsed.databaseName,
      serverVersion: parsed.serverVersion,
      schemaCount: schemas.length,
      tableCount: allTables.length,
      openApiPublicTableCount: publicTables.length,
      schemas,
      tables: allTables,
      views: parsed.views ?? [],
      functions: parsed.functions ?? [],
      metadataSource: "rpc",
    },
    statistics: {
      available: true,
      counts: parsed.aggregateCounts ?? emptyCounts,
    },
    migrations: {
      setupMethod,
      totalFiles: migrationFiles.length,
      files: migrationFiles,
      appliedVersions,
      appliedCount: appliedVersions.length,
      pendingFiles:
        setupMethod === "consolidated_one_click_setup" ? null : pendingFiles,
      pendingCount:
        setupMethod === "consolidated_one_click_setup"
          ? null
          : pendingFiles.length,
      seedStatus: parsed.seedDemoAcademyPresent ? "seeded" : "not_seeded",
      error: null,
    },
    storage: {
      status: storageStatus,
      connected: storageConnected,
      bucketCount,
      buckets,
      expectedBuckets: checkExpectedBuckets(storageConnected ? buckets : null),
      error: storageError,
    },
    securityInspection: {
      available: true,
      organizationCount: parsed.aggregateCounts?.organizations ?? null,
      publicTablesCount: publicTables.length,
      tablesWithOrgIdCount: tablesWithOrgId.length,
      rlsEnabledCount: rlsEnabledTables.length,
      rlsCoveragePercent,
      rlsDisabledTables,
      missingTenantPolicyWarnings,
      missingOrgIndexWarnings,
    },
  };
}
