# CoachHub / InstituteOS — Engineering Progress Log

## Current Status
- **Repository**: Connected to `https://github.com/er-rupesh7/instituteOS.git` (`main` branch).
- **Latest Completed Phase**: **Cross-Platform Architecture Audit & Capacitor Android Preparation** (Verified via TypeScript, ESLint, Vitest, Next.js Build, and Playwright E2E).
- **Date**: 2026-12-01

---

## Feature & Verification Matrix (Honest Status)

### 1. Completed in Phase 3A (Evidence-Based Audit & Diagnostics Hardening)
- **Live Supabase Audit Report ([SUPABASE_LIVE_AUDIT.md](./SUPABASE_LIVE_AUDIT.md))**:
  - Verified configuration source (`.env.local` only; no local `supabase` CLI or linked `supabase/config.toml` / `.temp`) and verified matching project refs between `NEXT_PUBLIC_SUPABASE_URL` (`https://viau***.supabase.co`) and `DATABASE_URL` (`db.viau***.supabase.co:5432`) without exposing credentials.
  - Executed read-only HTTP/OpenAPI/Auth/Storage probes:
    - Auth health: `200` (`GoTrue v2.199.0` — **Connected**)
    - PostgREST OpenAPI (`/rest/v1/`): `200`, `PUBLIC_DEFINITIONS_COUNT: 0`, `RPC_PATHS: []`
    - `organizations` non-HEAD select: `404 PGRST205` (`public.organizations` missing)
    - `get_schema_diagnostics()`: `404 PGRST202` (migration `0007` not applied)
    - Storage `listBuckets()`: `200`, `[]` (`0` buckets created remotely)
    - Direct Postgres host (`db.<ref>.supabase.co:5432`): IPv6-only DNS (`family: 6`), local TCP timeout (`TCP_POSTGRES_ERR: timeout`).
  - Audited all 7 migrations (`0001`–`0007`: **53 tables**, **53 RLS-enabled tables**, **104 RLS policies**, **5 Storage buckets**) and documented concrete SQL hardening findings (`director`/`management` role parity gaps in `0001`–`0005` policies, missing `student-documents` `INSERT` policy, and `storage_path_org_id` `search_path`).
- **Developer Control Center Hardening (`/__local/diagnostics`)**:
  - Updated [collector.ts](file:///Users/rupeshkumar/Documents/Antigravity%20Projects/Ed-Teach%20Platform/src/lib/diagnostics/collector.ts) and [DiagnosticsDashboardClient.tsx](file:///Users/rupeshkumar/Documents/Antigravity%20Projects/Ed-Teach%20Platform/src/components/diagnostics/DiagnosticsDashboardClient.tsx) to distinguish all 6 runtime states (`connected`, `not_configured`, `partially_configured`, `disconnected`, `permission_denied`, `unknown`), fix PostgREST `HEAD` false-positive (`204/null` on missing tables), probe OpenAPI + expected storage buckets, and strictly return `null` (`"Unavailable"`) whenever catalog/RLS/migration counts cannot be observed (never displaying `0` for unknown counts).
- **Database Verification Tests ([diagnostics.test.ts](file:///Users/rupeshkumar/Documents/Antigravity%20Projects/Ed-Teach%20Platform/src/lib/diagnostics/diagnostics.test.ts))**:
  - Added tests for `not_configured` (`null` unavailable counts), `partially_configured` (OpenAPI 0 defs + `PGRST205`/`PGRST202`), `permission_denied` (`401`/`403`), and automated SQL verification asserting all 53 tables enable RLS, `question_answer_keys` restricts access to staff only, and all 4 private buckets set `public = false`.

- **Consolidated One-Click Database Script (`supabase/ONE_CLICK_SETUP.sql`)**:
  - Consolidated `0001`–`0007` + `0008` RLS & storage hardening into a single SQL Editor-compatible transactional script (`BEGIN; ... COMMIT;`) with 53 deduplicated tables, 53 RLS-enabled tables, separated Super Admin control, strict `director` vs `management` RBAC separation, `student-documents` upload/read policies, `get_schema_diagnostics()` RPC, non-CLI setup manifest (`platform_settings.database_setup_manifest`), optional demo-data separation (`supabase/seed.sql`), and trailing catalog verification queries.
  - Updated `src/lib/diagnostics/collector.ts` & `src/components/diagnostics/DiagnosticsDashboardClient.tsx` to surface `setupMethod: "consolidated_one_click_setup"` honestly without faking CLI migration tracking.

### 2. Cross-Platform Architecture Audit & Capacitor Readiness (`docs/CROSS_PLATFORM_AUDIT.md`)
- Audited all portals, `/api/v1/*` routes (`0` Server Actions), multi-tenant auth, RLS, WebView/browser dependencies, and Next.js 15 Capacitor compatibility; produced a full feature-by-feature status matrix and Hosted HTTPS App Shell strategy (`ADR-010`).
- **Minimal Preparation Changes Implemented**:
  - `src/lib/auth/session.ts` wired into `tenant.ts`, `super-admin.ts`, `/api/v1/auth/me`, and `/api/v1/super-admin/*` to accept **both** SSR cookies and `Authorization: Bearer <supabase_jwt>` + `?orgSlug` / `x-organization-id`.
  - `src/lib/api/client.ts` (`resolveApiUrl`, `apiRequest`) centralized API communication (`NEXT_PUBLIC_API_BASE_URL` + Bearer header attachment + normalized error handling).
  - `src/lib/native/capabilities.ts` abstracted `detectRuntimePlatform()`, `openExternalDocument()`, `storageAdapter`, camera & notification probes cleanly with zero Capacitor package lock-in yet.
  - Added Android WebView `Viewport` (`viewportFit: "cover"`, `interactiveWidget: "resizes-content"`), `touch-action: manipulation`, and `pb-[env(safe-area-inset-bottom)]` on mobile bottom navigation (`PortalShell.tsx`).

### 3. Next Recommended Steps (Before Director Control Center / Phase 3)
1. Paste and run `supabase/ONE_CLICK_SETUP.sql` in **Supabase Dashboard → SQL Editor** and verify the trailing result table (`matched_tables_created = 53`, `matched_tables_with_rls = 53`, `valid_storage_buckets_present = 5`, `diagnostics_rpc_verified = true`), then verify at `/__local/diagnostics`.
2. Begin **Phase 3 (Director Control Center, Teacher Portal & Student Exam Hydration)**.

---

## Latest Verification Run
- `npm run typecheck`: Passed (`0` errors)
- `npm run lint`: Passed (`0` errors, `0` warnings)
- `npm run test`: Passed — **10 test files, 44 tests** (`src/lib/api/cross-platform.test.ts` adds 5 tests for Bearer JWT auth, `auth/me` multi-tenant resolution, `apiRequest`, and native capability fallback)
- `npm run build`: Passed cleanly (`/__local/diagnostics` & `/api/__local/diagnostics` built, gated to `404` in production)
- `npm run test:e2e`: Passed — **10/10 Playwright tests** (`27.8s`) across `360px`–`1366px` viewports
