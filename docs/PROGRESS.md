# CoachHub / InstituteOS — Engineering Progress Log

## Current Status
- **Repository**: Connected to `https://github.com/er-rupesh7/instituteOS.git` (`main` branch).
- **Latest Completed Phase**: **Phase 2.5 — Product Audit, UI/UX Correction & Local Developer Control Center** (Verified via TypeScript, ESLint, Vitest, Next.js Build, Dev Diagnostics Smoke Check, and Playwright E2E).
- **Date**: 2026-12-01

---

## Feature & Verification Matrix (Honest Status)

### 1. Implemented and Verified (Typecheck + Lint + Vitest + Build + Playwright E2E)
- **Full Product Audit ([PRODUCT_AUDIT.md](./PRODUCT_AUDIT.md))**:
  - Inspected all public pages, logins, portals, CMS website builder, manual payment center, branding config, super admin, migrations, and security boundaries across all 10 audit criteria.
- **UI/UX & Navigation Corrections**:
  - Added role-aligned visual portal themes (`student`, `parent`, `teacher`, `management`, `admin`, `super-admin`), working **Sign Out**, **Institute Home** navigation, and proper `#hash` active highlights in `src/components/layouts/PortalShell.tsx`.
  - Added shared skeleton primitives (`src/components/ui/skeleton.tsx`) and portal route loading skeleton (`src/app/[locale]/(portals)/loading.tsx`).
  - Added interactive lead pipeline stage selector (`ManagementLeadsClient.tsx` -> `PATCH /api/v1/crm/leads`) on `/management`.
  - Added `#proctoring` and `#scholarships` operational queue sections on `/admin`, loading/submitting states + `"Open Website Builder"` shortcut + admitted students roster table in `AdminOperationsClient.tsx`.
  - Added item Publish/Unpublish toggles, Delete actions (`POST /api/v1/website/items`), submitting feedback, empty states, and enriched Live Preview in `WebsiteBuilderClient.tsx`.
  - Replaced misleading `"Sign In"` CTA on `/teacher` with honest session recognition for authenticated staff.
  - Gated public institute self-onboarding (`POST /api/v1/orgs/onboard`) behind `ALLOW_PUBLIC_ORG_ONBOARDING=true` (returns `403 PUBLIC_ONBOARDING_DISABLED` when disabled).
- **Local-Only Developer Control Center (`/__local/diagnostics` & `/api/__local/diagnostics`)**:
  - Implemented via Next.js escaped underscore routes (`src/app/%5F%5Flocal/diagnostics/page.tsx` and `src/app/api/%5F%5Flocal/diagnostics/route.ts`) + `src/lib/diagnostics/collector.ts` + `src/components/diagnostics/DiagnosticsDashboardClient.tsx`.
  - Enforces **triple-layer production lockout** (`src/middleware.ts`, page `notFound()`, and API `404` whenever `NODE_ENV !== "development"`), plus `src/app/robots.ts` disallowing `/__local` and `/api/`.
  - Strictly excludes environment secret values, raw connection strings, JWTs (`sanitizeErrorMessage`), and student/parent PII.
- **Database Schema & Migration Separation (`docs/DATABASE_SCHEMA.md` & `supabase/migrations/202612010007_local_diagnostics_rpc.sql`)**:
  - Clearly distinguishes (1) Designed schema, (2) Migration files authored (`0001`–`0007` + `seed.sql`), (3) Migrations actually applied, and (4) Live DB features verified.

### 2. Live Supabase & Migration Status (Observed During Verification)
- **Supabase Project Connection**: `.env.local` is connected to Supabase (`databaseStatus: "connected"`, `authStatus: "healthy"`, `storageStatus: "connected"`, `bucketCount: 0`).
- **Pending Live Migrations**: `/api/__local/diagnostics` (verified in dev mode at `http://127.0.0.1:3102`) reported `metadataSource: "unavailable"` because `public.get_schema_diagnostics()` is not yet in the live Supabase schema cache. Apply `supabase/migrations/202612010001` through `202612010007` (plus optional `supabase/seed.sql`) via `supabase db push` or Supabase SQL Editor to populate live tables, buckets, and the schema explorer.

### 3. Next Recommended Phase (Waiting for Instruction)
- **Phase 3**: Interactive `/teacher` portal (Question Bank, Test Builder, DPP Generator, Attendance, Remedial Mentor) and live `/student` + `/student/exam/[attemptId]` workflows, preceded by pushing migrations `0001`–`0007` and creating Storage buckets in Supabase.

---

## Latest Verification Run
- `npm run typecheck`: Passed (0 errors)
- `npm run lint`: Passed (0 errors, 0 warnings)
- `npm run test`: Passed — 9 test files, 35 tests (`diagnostics.test.ts` adds 6 tests for dev-only access, prod 404 lockout, secret redaction, missing credentials, and PII-free RPC hierarchy)
- `npm run build`: Passed — 32 static + dynamic/API routes compiled (`/__local/diagnostics` & `/api/__local/diagnostics` present in build, blocked by middleware/runtime in prod)
- `npm run test:e2e`: Passed — 10/10 Playwright tests (10.0s), including `360px`–`1366px` overflow checks, production `404` lockout on `/__local/diagnostics` & `/api/__local/diagnostics`, and `403` onboarding gate
- Dev diagnostics smoke check (`next dev --port 3102`): `/__local/diagnostics` -> HTTP 200; `/api/__local/diagnostics` -> HTTP 200 JSON (`databaseStatus: "connected"`, zero secrets/PII)
