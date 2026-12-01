"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  FolderTree,
  HardDrive,
  KeyRound,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  DiagnosticServiceStatus,
  DiagnosticTableInfo,
  LocalDiagnosticsSnapshot,
} from "@/lib/diagnostics/collector";

const STATUS_META: Record<
  DiagnosticServiceStatus,
  { label: string; style: "ok" | "warn" | "err" | "muted" }
> = {
  connected: { label: "Connected", style: "ok" },
  not_configured: { label: "Not Configured", style: "warn" },
  partially_configured: { label: "Partially Configured", style: "warn" },
  disconnected: { label: "Disconnected", style: "err" },
  permission_denied: { label: "Permission Denied", style: "err" },
  unknown: { label: "Unknown", style: "muted" },
};

function fmtCount(value: number | null | undefined, unavailableLabel = "Unavailable"): string {
  return typeof value === "number" ? String(value) : unavailableLabel;
}

function StatusPill({
  ok,
  label,
  warn = false,
  muted = false,
}: {
  ok: boolean;
  label: string;
  warn?: boolean;
  muted?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : warn
            ? "border-amber-200 bg-amber-50 text-amber-800"
            : muted
              ? "border-slate-600 bg-slate-800 text-slate-300"
              : "border-red-200 bg-red-50 text-red-700"
      }`}
    >
      {ok ? (
        <CheckCircle2 className="h-3.5 w-3.5" />
      ) : warn || muted ? (
        <AlertTriangle className="h-3.5 w-3.5" />
      ) : (
        <XCircle className="h-3.5 w-3.5" />
      )}
      {label}
    </span>
  );
}

function ServiceStatusBadge({ status }: { status: DiagnosticServiceStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.unknown;
  return (
    <StatusPill
      ok={meta.style === "ok"}
      warn={meta.style === "warn"}
      muted={meta.style === "muted"}
      label={meta.label}
    />
  );
}

export function DiagnosticsDashboardClient({
  initialSnapshot,
}: {
  initialSnapshot: LocalDiagnosticsSnapshot;
}) {
  const [snapshot, setSnapshot] =
    useState<LocalDiagnosticsSnapshot>(initialSnapshot);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [expandedSchemas, setExpandedSchemas] = useState<Record<string, boolean>>({
    public: true,
    auth: false,
    storage: false,
  });
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>(
    {},
  );

  async function handleRefresh() {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const res = await fetch("/api/__local/diagnostics", {
        cache: "no-store",
      });
      if (!res.ok) {
        setRefreshError(`Diagnostics refresh failed (HTTP ${res.status})`);
        return;
      }
      const json = (await res.json()) as {
        success: boolean;
        data: LocalDiagnosticsSnapshot;
      };
      if (json.success && json.data) {
        setSnapshot(json.data);
      }
    } catch (err) {
      setRefreshError(
        err instanceof Error ? err.message : "Failed to refresh diagnostics",
      );
    } finally {
      setRefreshing(false);
    }
  }

  const query = search.trim().toLowerCase();
  const filteredTables = snapshot.database.tables.filter(
    (t) =>
      !query ||
      t.name.toLowerCase().includes(query) ||
      t.schema.toLowerCase().includes(query),
  );

  const tablesBySchema = filteredTables.reduce<
    Record<string, DiagnosticTableInfo[]>
  >((acc, tbl) => {
    const list = acc[tbl.schema] ?? [];
    list.push(tbl);
    acc[tbl.schema] = list;
    return acc;
  }, {});

  const schemaNames = Array.from(
    new Set([
      ...snapshot.database.schemas.filter(
        (s) => !query || s.toLowerCase().includes(query) || (tablesBySchema[s]?.length ?? 0) > 0,
      ),
      ...Object.keys(tablesBySchema),
    ]),
  ).sort();

  const statEntries: [string, number | null][] = [
    ["Organizations", snapshot.statistics.counts.organizations ?? null],
    ["Profiles", snapshot.statistics.counts.profiles ?? null],
    ["Students", snapshot.statistics.counts.students ?? null],
    ["Guardians", snapshot.statistics.counts.guardians ?? null],
    ["Teachers", snapshot.statistics.counts.teachers ?? null],
    ["Employees", snapshot.statistics.counts.employees ?? null],
    ["Batches", snapshot.statistics.counts.batches ?? null],
    ["Tests", snapshot.statistics.counts.tests ?? null],
    ["Questions", snapshot.statistics.counts.questions ?? null],
    ["Attendance Records", snapshot.statistics.counts.attendanceRecords ?? null],
    ["Fee Invoices", snapshot.statistics.counts.feeInvoices ?? null],
    ["Payment Claims", snapshot.statistics.counts.paymentClaims ?? null],
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Database className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-white">
                  InstituteOS Developer Control Center
                </h1>
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold uppercase text-amber-300 border border-amber-500/30">
                  Local Dev Only
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Read-only health, schema hierarchy, migrations, storage &amp; RLS inspection
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">
              Last checked: {new Date(snapshot.checkedAt).toLocaleTimeString()}
            </span>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {refreshError ? (
          <div className="rounded-lg border border-red-500/40 bg-red-950/60 p-3 text-xs text-red-200">
            {refreshError}
          </div>
        ) : null}

        {/* 1 & 2. Application Health + Supabase Status */}
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <Server className="h-4 w-4 text-indigo-400" />
                Application Health
              </h2>
              <StatusPill
                ok={snapshot.application.apiHealth === "ok"}
                label={`ENV: ${snapshot.application.environment}`}
              />
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-950/70 p-3">
                <dt className="text-slate-400">Version</dt>
                <dd className="mt-1 font-mono font-semibold text-white">
                  v{snapshot.application.version}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-3">
                <dt className="text-slate-400">Git Branch / Commit</dt>
                <dd className="mt-1 font-mono font-semibold text-white">
                  {snapshot.application.gitBranch ?? "N/A"} @{" "}
                  {snapshot.application.gitCommit ?? "N/A"}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-3">
                <dt className="text-slate-400">Next.js Server / Build</dt>
                <dd className="mt-1 font-semibold text-white">
                  {snapshot.application.nextServerStatus} •{" "}
                  {snapshot.application.buildIdPresent
                    ? ".next build present"
                    : "dev mode (no .next/BUILD_ID)"}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-3">
                <dt className="text-slate-400">Config Validation</dt>
                <dd className="mt-1 font-semibold text-white">
                  {snapshot.application.configValidation.supabaseServerReady
                    ? "Valid (Server + Public)"
                    : `Missing: ${snapshot.application.configValidation.missingKeys.join(", ") || "none"}`}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                  <Database className="h-4 w-4 text-emerald-400" />
                  Supabase Connection Status
                </h2>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Source:{" "}
                  <code>
                    {snapshot.supabase.configSource === "local_env"
                      ? ".env.local"
                      : "unconfigured"}
                  </code>{" "}
                  • CLI Linked: <code>{snapshot.supabase.cliLinked ? "Yes" : "No"}</code>
                </p>
              </div>
              <ServiceStatusBadge status={snapshot.supabase.overallStatus} />
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-lg bg-slate-950/70 p-3">
                <p className="text-slate-400">PostgreSQL / Schema</p>
                <p className="mt-1 font-semibold text-white">
                  {STATUS_META[snapshot.supabase.databaseStatus]?.label ?? snapshot.supabase.databaseStatus}
                </p>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-3">
                <p className="text-slate-400">Auth</p>
                <p className="mt-1 font-semibold text-white">
                  {STATUS_META[snapshot.supabase.authStatus]?.label ?? snapshot.supabase.authStatus}
                </p>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-3">
                <p className="text-slate-400">Storage</p>
                <p className="mt-1 font-semibold text-white">
                  {STATUS_META[snapshot.supabase.storageStatus]?.label ?? snapshot.supabase.storageStatus}
                </p>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-3">
                <p className="text-slate-400">Realtime</p>
                <p className="mt-1 font-semibold text-white">
                  {STATUS_META[snapshot.supabase.realtimeStatus]?.label ?? snapshot.supabase.realtimeStatus}
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-slate-950/70 p-2.5">
                <p className="text-[11px] text-slate-400">Schemas Count</p>
                <p className="mt-0.5 font-mono font-semibold text-white">
                  {fmtCount(snapshot.database.schemaCount)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-2.5">
                <p className="text-[11px] text-slate-400">Catalog Tables Count</p>
                <p className="mt-0.5 font-mono font-semibold text-white">
                  {fmtCount(snapshot.database.tableCount)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-2.5">
                <p className="text-[11px] text-slate-400">Public OpenAPI Tables</p>
                <p className="mt-0.5 font-mono font-semibold text-white">
                  {fmtCount(snapshot.database.openApiPublicTableCount)}
                </p>
              </div>
            </div>

            {snapshot.supabase.lastError ? (
              <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-950/40 p-3 text-xs text-amber-200">
                {snapshot.supabase.lastError}
              </div>
            ) : null}
          </section>
        </div>

        {/* 4. Safe Aggregate Database Statistics */}
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">
              Database Statistics (Aggregate Counts Only — Zero PII)
            </h2>
            <span className="text-xs text-slate-400">
              {snapshot.statistics.available
                ? "Live aggregate counts"
                : "Counts unavailable until database is connected"}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
            {statEntries.map(([label, value]) => (
              <div key={label} className="rounded-lg bg-slate-950/80 p-3">
                <p className="truncate text-[11px] text-slate-400">{label}</p>
                <p className="mt-1 font-mono text-lg font-bold text-white">
                  {value === null ? "—" : value}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Dynamic Collapsible Database Hierarchy Explorer */}
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <FolderTree className="h-4 w-4 text-sky-400" />
                Database Hierarchy Explorer
              </h2>
              <p className="text-xs text-slate-400">
                {snapshot.database.metadataSource === "rpc"
                  ? `Database: ${snapshot.database.databaseName} • ${snapshot.database.tables.length} tables • ${snapshot.database.views.length} views • ${snapshot.database.functions.length} functions`
                  : "Metadata tree unavailable — connect Supabase and apply migration 0007."}
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter schema or table..."
                className="h-10 w-full rounded-lg border border-slate-700 bg-slate-950 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {snapshot.database.metadataSource !== "rpc" ? (
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
              No live PostgreSQL catalog metadata available. Add Supabase credentials in{" "}
              <code>.env.local</code> and apply{" "}
              <code>supabase/migrations/202612010007_local_diagnostics_rpc.sql</code>.
            </div>
          ) : (
            <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3 font-mono text-xs">
              <div className="font-bold text-sky-300">
                Supabase Project → PostgreSQL ({snapshot.database.databaseName})
              </div>

              {schemaNames.map((schema) => {
                const tables = tablesBySchema[schema] ?? [];
                const open = expandedSchemas[schema] ?? false;
                return (
                  <div key={schema} className="ml-3 border-l border-slate-800 pl-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSchemas((prev) => ({
                          ...prev,
                          [schema]: !open,
                        }))
                      }
                      className="flex w-full items-center gap-2 rounded py-1.5 text-left text-slate-200 hover:bg-slate-900"
                    >
                      {open ? (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                      )}
                      <span className="font-semibold text-indigo-300">
                        schema: {schema}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        ({tables.length} tables)
                      </span>
                    </button>

                    {open ? (
                      <div className="ml-4 space-y-1.5 py-1">
                        {tables.map((tbl) => {
                          const key = `${tbl.schema}.${tbl.name}`;
                          const tblOpen = expandedTables[key] ?? false;
                          return (
                            <div
                              key={key}
                              className="rounded border border-slate-800/80 bg-slate-900/60 p-2"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedTables((prev) => ({
                                    ...prev,
                                    [key]: !tblOpen,
                                  }))
                                }
                                className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
                              >
                                <span className="flex items-center gap-1.5 font-semibold text-white">
                                  {tblOpen ? (
                                    <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                                  )}
                                  {tbl.name}
                                </span>
                                <span className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span
                                    className={`rounded px-1.5 py-0.5 ${
                                      tbl.rlsEnabled
                                        ? "bg-emerald-500/20 text-emerald-300"
                                        : "bg-red-500/20 text-red-300"
                                    }`}
                                  >
                                    {tbl.rlsEnabled ? "RLS ON" : "RLS OFF"}
                                  </span>
                                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                                    {tbl.columns.length} cols
                                  </span>
                                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-slate-300">
                                    {tbl.policies.length} policies
                                  </span>
                                </span>
                              </button>

                              {tblOpen ? (
                                <div className="mt-2 space-y-2 border-t border-slate-800 pt-2 text-[11px]">
                                  <div>
                                    <p className="font-semibold text-slate-400">
                                      Columns:
                                    </p>
                                    <div className="mt-1 grid gap-1 sm:grid-cols-2">
                                      {tbl.columns.map((c) => (
                                        <div
                                          key={c.name}
                                          className="flex items-center justify-between rounded bg-slate-950 px-2 py-1"
                                        >
                                          <span className="text-slate-200">
                                            {c.isPrimaryKey ? (
                                              <KeyRound className="mr-1 inline h-3 w-3 text-amber-400" />
                                            ) : null}
                                            {c.name}
                                          </span>
                                          <span className="text-slate-400">
                                            {c.dataType}
                                            {c.isNullable ? "?" : ""}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>

                                  {tbl.foreignKeys.length > 0 ? (
                                    <div>
                                      <p className="font-semibold text-slate-400">
                                        Foreign Keys:
                                      </p>
                                      <ul className="mt-1 space-y-0.5 text-sky-300">
                                        {tbl.foreignKeys.map((fk, idx) => (
                                          <li key={idx}>
                                            {fk.column} → {fk.refSchema}.{fk.refTable}.{fk.refColumn}
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  ) : null}

                                  {tbl.indexes.length > 0 ? (
                                    <div>
                                      <p className="font-semibold text-slate-400">
                                        Indexes ({tbl.indexes.length}):
                                      </p>
                                      <p className="mt-0.5 text-slate-300">
                                        {tbl.indexes.map((ix) => ix.name).join(", ")}
                                      </p>
                                    </div>
                                  ) : null}

                                  {tbl.policies.length > 0 ? (
                                    <div>
                                      <p className="font-semibold text-slate-400">
                                        RLS Policies:
                                      </p>
                                      <ul className="mt-1 space-y-0.5 text-emerald-300">
                                        {tbl.policies.map((pol) => (
                                          <li key={pol.name}>
                                            [{pol.command}] {pol.name}
                                          </li>
                                        ))}
                                      </ul>
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 5, 6 & 7. Migrations, Storage & Security Inspection */}
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="mb-3 text-sm font-bold text-white">
              Migration Status (Read-Only)
            </h2>
            <div className="space-y-2 text-xs">
              <p>
                Setup mode:{" "}
                <strong className="text-sky-300">
                  {snapshot.migrations.setupMethod === "consolidated_one_click_setup"
                    ? "Consolidated ONE_CLICK_SETUP.sql (not CLI-tracked)"
                    : snapshot.migrations.setupMethod === "cli_tracked"
                      ? "Supabase CLI migrations"
                      : snapshot.migrations.setupMethod === "manual_or_unverified"
                        ? "Manual / unverified"
                        : "Unavailable"}
                </strong>
              </p>
              <p>
                Migration files on disk:{" "}
                <strong>{snapshot.migrations.totalFiles}</strong>
              </p>
              <p>
                CLI-tracked applied:{" "}
                <strong>{fmtCount(snapshot.migrations.appliedCount)}</strong>
              </p>
              <p>
                CLI pending:{" "}
                <strong>{fmtCount(snapshot.migrations.pendingCount, "Unavailable (SQL Editor mode)")}</strong>
              </p>
              <p>
                Seed status (<code>demo-academy</code>):{" "}
                <strong>{snapshot.migrations.seedStatus}</strong>
              </p>
              <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded bg-slate-950 p-2 font-mono text-[11px] text-slate-300">
                {snapshot.migrations.files.map((f) => {
                  const ver = f.split("_")[0] ?? "";
                  const applied =
                    snapshot.migrations.appliedVersions?.includes(ver);
                  return (
                    <li key={f} className="flex justify-between gap-2">
                      <span className="truncate">{f}</span>
                      <span
                        className={
                          applied
                            ? "text-emerald-400"
                            : snapshot.migrations.appliedVersions === null
                              ? "text-slate-500"
                              : "text-amber-400"
                        }
                      >
                        {applied
                          ? "applied"
                          : snapshot.migrations.appliedVersions === null
                            ? "?"
                            : "pending"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                <HardDrive className="h-4 w-4 text-amber-400" />
                Storage Buckets ({fmtCount(snapshot.storage.bucketCount)})
              </h2>
              <ServiceStatusBadge status={snapshot.storage.status} />
            </div>
            {!snapshot.storage.connected ? (
              <p className="text-xs text-slate-400">
                {snapshot.storage.error ?? "Storage unavailable."}
              </p>
            ) : (
              <div className="space-y-3">
                {snapshot.storage.buckets.length === 0 ? (
                  <p className="rounded bg-slate-950/70 p-2.5 text-xs text-amber-300">
                    Storage connected: 0 buckets exist remotely. Expected 5 InstituteOS buckets.
                  </p>
                ) : null}
                <ul className="space-y-1.5 text-xs">
                  {snapshot.storage.expectedBuckets.map((exp) => (
                    <li
                      key={exp.name}
                      className="flex items-center justify-between rounded bg-slate-950 px-3 py-2"
                    >
                      <div>
                        <span className="font-mono font-semibold">{exp.name}</span>
                        <span className="ml-2 text-[11px] text-slate-500">
                          ({exp.expectedPublic ? "expected: public" : "expected: private"})
                        </span>
                      </div>
                      {exp.exists === null ? (
                        <StatusPill ok={false} muted label="Unknown" />
                      ) : !exp.exists ? (
                        <StatusPill ok={false} warn label="Missing" />
                      ) : exp.actualPublic !== exp.expectedPublic ? (
                        <StatusPill ok={false} label="Visibility Mismatch" />
                      ) : (
                        <StatusPill
                          ok
                          label={exp.actualPublic ? "Public OK" : "Private OK"}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900 p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Tenant &amp; RLS Inspection
            </h2>
            {!snapshot.securityInspection.available ? (
              <div className="space-y-1.5 text-xs text-slate-400">
                <p>
                  Organizations count:{" "}
                  <strong>{fmtCount(snapshot.securityInspection.organizationCount)}</strong>
                </p>
                <p>
                  RLS Coverage:{" "}
                  <strong>
                    {snapshot.securityInspection.rlsCoveragePercent === null
                      ? "Unavailable"
                      : `${snapshot.securityInspection.rlsCoveragePercent}%`}
                  </strong>
                </p>
                <p className="pt-1 text-slate-500">
                  Full tenant &amp; RLS inspection requires live catalog metadata (migration 0007).
                </p>
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                <p>
                  Organizations count:{" "}
                  <strong>{fmtCount(snapshot.securityInspection.organizationCount)}</strong>
                </p>
                <p>
                  Public tables:{" "}
                  <strong>{fmtCount(snapshot.securityInspection.publicTablesCount)}</strong>{" "}
                  • With <code>org_id</code>:{" "}
                  <strong>{fmtCount(snapshot.securityInspection.tablesWithOrgIdCount)}</strong>
                </p>
                <p>
                  RLS Enabled:{" "}
                  <strong>{fmtCount(snapshot.securityInspection.rlsEnabledCount)}</strong> •
                  RLS Coverage:{" "}
                  <strong>
                    {snapshot.securityInspection.rlsCoveragePercent === null
                      ? "Unavailable"
                      : `${snapshot.securityInspection.rlsCoveragePercent}%`}
                  </strong>{" "}
                  • Disabled:{" "}
                  <strong>{fmtCount(snapshot.securityInspection.rlsDisabledTables?.length)}</strong>
                </p>
                {(snapshot.securityInspection.missingTenantPolicyWarnings?.length ?? 0) > 0 ? (
                  <div className="rounded border border-red-500/40 bg-red-950/40 p-2 text-red-200">
                    Missing tenant RLS/policies:{" "}
                    {snapshot.securityInspection.missingTenantPolicyWarnings!.join(", ")}
                  </div>
                ) : (
                  <p className="text-emerald-300">
                    All tenant-owned tables have RLS enabled &amp; policies present.
                  </p>
                )}
                {(snapshot.securityInspection.missingOrgIndexWarnings?.length ?? 0) > 0 ? (
                  <div className="rounded border border-amber-500/40 bg-amber-950/40 p-2 text-amber-200">
                    Missing <code>organization_id</code> index:{" "}
                    {snapshot.securityInspection.missingOrgIndexWarnings!.join(", ")}
                  </div>
                ) : null}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
