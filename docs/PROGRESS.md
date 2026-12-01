# CoachHub / InstituteOS — Engineering Progress Log

## Current Status
- **Repository**: Connected to `https://github.com/er-rupesh7/instituteOS.git` (`main` branch).
- **Direction Correction Completed (Audit & Architecture)**: Full audit of existing routes, APIs, migrations, RLS, auth, branding, payments, and responsive UI completed in `docs/PRODUCT_GAP_ANALYSIS.md`; `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/DECISIONS.md` (ADR-009), and `docs/KNOWN_ISSUES.md` revised for the **Institute-First Operating Platform** direction. Awaiting next implementation instruction for Phase A.
- **Date**: 2026-12-01

---

## Feature & Verification Matrix (Honest Status)

### 1. Implemented and Tested (Verified via Vitest + Playwright + Build)
- **Scoring, Leveling, Scholarships & Remedial Engines** (`src/lib/domain/*`):
  - Unit tested (`scoring.test.ts`, `engines.test.ts`): single/multiple/numerical/integer scoring, deterministic seeded shuffle, cohort percentile, `A+`–`D` level bands, integrity-gated versioned scholarships, weak-topic detection.
- **Manual Payment Provider & Invoice Ledger** (`src/lib/payments/*`, `src/lib/validators/index.ts`):
  - Unit tested (`payments.test.ts`): `ManualPaymentProvider` always creates `pending_verification`, UTR required for UPI/bank transfers, partial payments, multiple installments, overpayments, waived invoices, non-admin verification denial, duplicate approval prevention.
- **White-Label Branding System** (`config/institute.config.json`, `src/lib/branding/*`, `src/app/api/v1/branding/route.ts`):
  - Unit + E2E tested (`branding.test.ts`, `responsive.spec.ts`): JSON schema validation, fallback on missing/invalid config, strict precedence (`System < institute.config.json < organization_branding`), cross-org isolation.
- **RBAC, Super Admin Separation, Rate Limiting, Private Proof Path Guard & Env Validation** (`src/lib/auth/rbac.ts`, `tenant.ts`, `super-admin.ts`, `src/lib/env.ts`, `src/lib/security/rate-limit.ts`):
  - Unit tested with mocked Supabase clients (`security.test.ts`): role permissions, `resolveSuperAdminContext` rejecting institute owners/admins, `resolveTenantContext` rejecting cross-org `x-organization-id`, private `payment-proofs` cross-tenant & other-student denial, `validateEnvironment()` placeholder/missing key detection, sliding-window rate limiter.
- **Responsive Multilingual UI (`en`, `hi`, `mr`) & Exam Runner Preview**:
  - Playwright verified (`e2e/responsive.spec.ts`): 7/7 tests passed across `360px`, `390px`, `768px`, `1024px`, `1366px` with HTTP 200 and zero horizontal overflow on all 13 routes, plus `/api/v1/branding`, `/api/v1/health`, and Manual Payment Center rendering.

### 2. Implemented (Code Complete) — Not Integration-Tested Against Live PostgreSQL
- **Supabase SQL Migrations & RLS** (`supabase/migrations/202612010001..0005.sql` + `supabase/seed.sql`):
  - Full schema, foreign keys, unique UTR partial index, RLS policies on all tenant-owned tables, `storage.objects` bucket policies (`payment-proofs`, `proctoring-snapshots`, `student-documents`, `branding-assets`).
  - Pending live execution once Supabase credentials are added (`docs/SUPABASE_SETUP.md`).
- **Database-Backed API Routes & Portal Workflows**:
  - Manual payment submission (`POST /api/v1/payments/manual`), verification (`POST /api/v1/payments/[paymentId]/verify`), payment settings (`GET/PUT /api/v1/payments/settings`), signed proof URLs (`GET/POST /api/v1/payments/proof-upload-url`), student registration (`/api/v1/students`), invoices (`/api/v1/fees/invoices`), branding persistence (`PUT /api/v1/branding`), Super Admin control center (`/api/v1/super-admin/*`), onboarding, CRM leads, consent, questions, tests, attempts, proctoring, scholarships, batches, attendance, DPPs.
  - Interactive UI clients wired to these endpoints: `ManualPaymentCenter`, `AdminOperationsClient`, `SuperAdminDashboardClient`, `PublicEnquiryForm`, `ExamRunnerClient`.

### 3. Development-Mode / Unconfigured-Credential Behavior
- When `.env.local` Supabase keys are absent or placeholders, `validateEnvironment()` detects missing keys cleanly:
  - Public routes, branding config (`config/institute.config.json`), and `/api/v1/health` continue to function safely.
  - Portal pages (`/admin`, `/student`, `/parent`, `/super-admin`) display explicit setup/configuration instructions instead of faking database operations.
  - Database-mutating API routes return structured `503 SUPABASE_NOT_CONFIGURED` responses.

### 4. Not Implemented / Deferred
- Online payment gateway integrations (Razorpay, Stripe, Cashfree) — intentionally deferred per Phase requirements.
- Teacher Question Bank / Test Builder / DPP interactive browser forms (APIs exist; UI forms planned next).
- Live SMS OTP delivery provider & automated email/WhatsApp dispatch workers.
- Native Expo / React Native mobile app (API contracts ready).

---

## Latest Verification Run
- `npm run typecheck`: Passed (0 errors)
- `npm run lint`: Passed (0 errors, 0 warnings)
- `npm run test`: Passed — 7 test files, 25 tests
- `npm run build`: Passed — 26/26 routes compiled
- `npm run test:e2e`: Passed — 7/7 Playwright tests (5.2s)
