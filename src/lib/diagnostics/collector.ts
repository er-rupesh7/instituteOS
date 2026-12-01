import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { validateEnvironment } from "@/lib/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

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
    databaseStatus: "connected" | "disconnected" | "not_configured";
    authStatus: "healthy" | "unreachable" | "not_configured";
    storageStatus: "connected" | "error" | "not_configured";
    realtimeStatus: "reachable" | "unknown" | "not_configured";
    lastError: string | null;
  };
  database: {
    databaseName: string | null;
    serverVersion: string | null;
    schemas: string[];
    tables: DiagnosticTableInfo[];
    views: { schema: string; name: string }[];
    functions: { schema: string; name: string; resultType: string }[];
    metadataSource: "rpc" | "unavailable";
  };
  statistics: {
    available: boolean;
    counts: Record<string, number | null>;
  };
  migrations: {
    totalFiles: number;
    files: string[];
    appliedVersions: string[] | null;
    pendingFiles: string[] | null;
    seedStatus: "seeded" | "not_seeded" | "unknown";
    error: string | null;
  };
  storage: {
    connected: boolean;
    buckets: DiagnosticBucketInfo[];
    error: string | null;
  };
  securityInspection: {
    available: boolean;
    organizationCount: number | null;
    publicTablesCount: number;
    tablesWithOrgIdCount: number;
    rlsEnabledCount: number;
    rlsDisabledTables: string[];
    missingTenantPolicyWarnings: string[];
    missingOrgIndexWarnings: string[];
  };
}

export function isLocalDiagnosticsAllowed(): boolean {
  return process.env.NODE_ENV === "development";
}

export function sanitizeErrorMessage(raw: string): string {
  return raw
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "[REDACTED_CONNECTION_STRING]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[REDACTED_JWT]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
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

export async function collectLocalDiagnostics(): Promise<LocalDiagnosticsSnapshot> {
  const checkedAt = new Date().toISOString();
  const env = validateEnvironment();
  const git = readGitMetadata();
  const migrationFiles = listLocalMigrationFiles();
  const buildIdPresent = fs.existsSync(
    path.join(process.cwd(), ".next", "BUILD_ID"),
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
        configured: false,
        databaseStatus: "not_configured",
        authStatus: "not_configured",
        storageStatus: "not_configured",
        realtimeStatus: "not_configured",
        lastError:
          "Supabase credentials are not configured in .env.local.",
      },
      database: {
        databaseName: null,
        serverVersion: null,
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
        totalFiles: migrationFiles.length,
        files: migrationFiles,
        appliedVersions: null,
        pendingFiles: null,
        seedStatus: "unknown",
        error: null,
      },
      storage: {
        connected: false,
        buckets: [],
        error: "Supabase credentials are not configured.",
      },
      securityInspection: {
        available: false,
        organizationCount: null,
        publicTablesCount: 0,
        tablesWithOrgIdCount: 0,
        rlsEnabledCount: 0,
        rlsDisabledTables: [],
        missingTenantPolicyWarnings: [],
        missingOrgIndexWarnings: [],
      },
    };
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const admin = createSupabaseAdminClient();

  let authStatus: "healthy" | "unreachable" = "unreachable";
  let realtimeStatus: "reachable" | "unknown" = "unknown";
  let storageConnected = false;
  let storageError: string | null = null;
  let buckets: DiagnosticBucketInfo[] = [];

  try {
    const authRes = await fetch(`${supabaseUrl}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(4000),
    });
    if (authRes.ok) authStatus = "healthy";
  } catch {
    authStatus = "unreachable";
  }

  try {
    const rtRes = await fetch(`${supabaseUrl}/realtime/v1/`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(3000),
    });
    // Any HTTP response from /realtime/v1 confirms service reachability
    if (rtRes.status > 0) realtimeStatus = "reachable";
  } catch {
    realtimeStatus = "unknown";
  }

  try {
    const { data: bucketList, error: bErr } = await admin.storage.listBuckets();
    if (bErr) {
      storageError = sanitizeErrorMessage(bErr.message);
    } else {
      storageConnected = true;
      buckets = (bucketList ?? []).map((b) => ({
        id: b.id,
        name: b.name,
        public: Boolean(b.public),
        createdAt: b.created_at ?? null,
      }));
    }
  } catch (err) {
    storageError = sanitizeErrorMessage(
      err instanceof Error ? err.message : "Storage check failed",
    );
  }

  // Call least-privileged read-only schema diagnostics RPC
  const { data: rpcData, error: rpcErr } = await admin.rpc(
    "get_schema_diagnostics",
  );

  if (rpcErr || !rpcData) {
    const sanitized = sanitizeErrorMessage(
      rpcErr?.message ?? "Diagnostic RPC unavailable",
    );

    // Check basic connectivity via safe count query on organizations
    const { count: orgCount, error: orgErr } = await admin
      .from("organizations")
      .select("id", { count: "exact", head: true });

    const dbConnected = !orgErr;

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
        databaseStatus: dbConnected ? "connected" : "disconnected",
        authStatus,
        storageStatus: storageConnected ? "connected" : "error",
        realtimeStatus,
        lastError: dbConnected
          ? `Connected to Supabase, but diagnostic metadata RPC is pending (${sanitized}). Apply migration 202612010007_local_diagnostics_rpc.sql.`
          : sanitized,
      },
      database: {
        databaseName: null,
        serverVersion: null,
        schemas: [],
        tables: [],
        views: [],
        functions: [],
        metadataSource: "unavailable",
      },
      statistics: {
        available: dbConnected,
        counts: {
          ...emptyCounts,
          organizations: dbConnected ? (orgCount ?? 0) : null,
        },
      },
      migrations: {
        totalFiles: migrationFiles.length,
        files: migrationFiles,
        appliedVersions: null,
        pendingFiles: null,
        seedStatus: "unknown",
        error: sanitized,
      },
      storage: {
        connected: storageConnected,
        buckets,
        error: storageError,
      },
      securityInspection: {
        available: false,
        organizationCount: dbConnected ? (orgCount ?? 0) : null,
        publicTablesCount: 0,
        tablesWithOrgIdCount: 0,
        rlsEnabledCount: 0,
        rlsDisabledTables: [],
        missingTenantPolicyWarnings: [],
        missingOrgIndexWarnings: [],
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

  const appliedSet = new Set(parsed.appliedMigrations ?? []);
  const pendingFiles = migrationFiles.filter((file) => {
    const versionPrefix = file.split("_")[0] ?? "";
    return !appliedSet.has(versionPrefix);
  });

  const publicTables = (parsed.tables ?? []).filter(
    (t) => t.schema === "public",
  );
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
      databaseStatus: "connected",
      authStatus,
      storageStatus: storageConnected ? "connected" : "error",
      realtimeStatus,
      lastError: storageError,
    },
    database: {
      databaseName: parsed.databaseName,
      serverVersion: parsed.serverVersion,
      schemas: parsed.schemas ?? [],
      tables: parsed.tables ?? [],
      views: parsed.views ?? [],
      functions: parsed.functions ?? [],
      metadataSource: "rpc",
    },
    statistics: {
      available: true,
      counts: parsed.aggregateCounts ?? emptyCounts,
    },
    migrations: {
      totalFiles: migrationFiles.length,
      files: migrationFiles,
      appliedVersions: parsed.appliedMigrations ?? [],
      pendingFiles,
      seedStatus: parsed.seedDemoAcademyPresent ? "seeded" : "not_seeded",
      error: null,
    },
    storage: {
      connected: storageConnected,
      buckets,
      error: storageError,
    },
    securityInspection: {
      available: true,
      organizationCount: parsed.aggregateCounts?.organizations ?? null,
      publicTablesCount: publicTables.length,
      tablesWithOrgIdCount: tablesWithOrgId.length,
      rlsEnabledCount: rlsEnabledTables.length,
      rlsDisabledTables,
      missingTenantPolicyWarnings,
      missingOrgIndexWarnings,
    },
  };
}
