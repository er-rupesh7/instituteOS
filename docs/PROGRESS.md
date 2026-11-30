# CoachHub — Engineering Progress Log

## Current Status
- **Completed Milestones**: Milestone 0 (Architecture & Tooling), Milestone 1 (Database Schema, RLS & Multi-Tenant Core), Milestone 2 (Auth, Responsive Portals & i18n), and Core Domain/API Slices (Milestones 3–7 foundation).
- **Date**: 2026-12-01

---

## Implemented Work

### Phase A: Architecture, Schema & Engineering Rules
- `docs/ARCHITECTURE.md` — 15-section system architecture covering all 22 modules, 7 roles, multi-tenancy, exam engine, proctoring, scholarship/level engines, remedial loop, responsive design, security, and deployment.
- `docs/DATABASE_SCHEMA.md` — Complete PostgreSQL schema & RLS isolation design.
- `docs/IMPLEMENTATION_PLAN.md`, `docs/DECISIONS.md` (ADR-001 to ADR-005), `docs/KNOWN_ISSUES.md`, `docs/PROGRESS.md`.
- `.agents/rules/` — `architecture.md`, `coding-standards.md`, `database-security.md`, `responsive-design.md`, `testing.md`.

### Phase B & C: Application, Database Migrations, APIs, Portals & Tests
- **Next.js App Router + TypeScript Strict + Tailwind CSS + ESLint + PWA Manifest**:
  - `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `.env.example`, `.gitignore`.
  - `src/app/manifest.ts`, `public/icon.svg`, `src/app/globals.css`.
- **Supabase Migrations & RLS (`supabase/migrations/`)**:
  - `202612010001_core_tenancy_rbac.sql` — Platform admins, SaaS plans/subscriptions, organizations, branches, academic sessions, profiles, memberships, RLS helpers (`is_super_admin`, `is_org_member`, `has_org_role`), private storage buckets (`proctoring-snapshots`, `student-documents`, `fee-receipts`), and default SaaS plan seeds.
  - `202612010002_crm_consent_students.sql` — Website pages, leads, lead activities, students, guardians, student-guardian links, consent records, and guardian/self RLS helpers.
  - `202612010003_assessment_proctoring.sql` — Subjects, topics, questions, physically isolated `question_answer_keys` (staff-only RLS), tests, sections, test questions, attempts, answers, results, proctoring events, and snapshots.
  - `202612010004_leveling_scholarships_academics_fees.sql` — Level policies/assignments, versioned scholarship policies/awards, weak topics, remedial plans, batches, enrollments, attendance, DPPs, fee plans/invoices/payments, notifications, and append-only `audit_logs`.
- **Core Domain Engines, Validators, Auth & Security (`src/lib/`)**:
  - `src/types/domain.ts`, `src/lib/validators/index.ts`
  - `src/lib/domain/scoring.ts` (deterministic seeded shuffle, single/multi/numerical/integer scoring, topic breakdown, percentile)
  - `src/lib/domain/leveling.ts` (`A+`, `A`, `B`, `C`, `D` placement)
  - `src/lib/domain/scholarship.ts` (versioned slabs + evaluated & proctoring integrity gate)
  - `src/lib/domain/remedial.ts` (weak-topic detection)
  - `src/lib/auth/rbac.ts`, `src/lib/auth/tenant.ts` (server-side org membership resolution)
  - `src/lib/security/webhook.ts` (timing-safe Razorpay HMAC verification), `src/lib/security/rate-limit.ts`, `src/lib/security/audit.ts`
  - `src/lib/supabase/browser.ts`, `server.ts`, `admin.ts`, `src/middleware.ts`
- **API Endpoints (`src/app/api/v1/`)**:
  - `health`, `orgs/onboard`, `crm/leads`, `consent`, `questions`, `tests`, `attempts/start`, `attempts/[attemptId]/answers`, `attempts/[attemptId]/submit`, `proctoring/events`, `proctoring/upload-url`, `proctoring/[attemptId]/review`, `scholarships/[awardId]/decision`, `batches`, `attendance`, `dpps`, `fees/invoices`, `webhooks/razorpay`.
- **Multilingual UI (`en`, `hi`, `mr`) & Portals (`src/app/[locale]/`)**:
  - `messages/{en,hi,mr}.json`, `src/i18n/{routing,request,navigation}.ts`, `LocaleSwitcher.tsx`, `PortalShell.tsx`
  - Landing page (`/`), Sample Microsite (`/[orgSlug]`), Staff Login (`/login/staff`), OTP Login (`/login/otp`), Institute Onboarding (`/onboarding`)
  - Admin (`/admin`), Teacher (`/teacher`), Student (`/student`), Parent (`/parent`), Super Admin (`/super-admin`), and Online Exam Runner (`/student/exam/[attemptId]`).

---

## Verification Executed
- `npm run typecheck`: Passed (0 errors).
- `npm run lint`: Passed (0 errors, 0 warnings).
- `npm run test` (Vitest): Passed — 5 test files, 14 tests (`scoring.test.ts`, `engines.test.ts`, `security.test.ts`, `validators.test.ts`, `health/route.test.ts`).
- `npm run build` (Next.js production build): Passed — 18/18 static/route builds succeeded.
- `npm run test:e2e` (Playwright): Passed — 6/6 tests passed in 10.9s verifying HTTP 200 and zero horizontal overflow across `360px`, `390px`, `768px`, `1024px`, and `1366px` for all 13 routes + interactive Exam Runner preview.

## Known Limitations
- See `docs/KNOWN_ISSUES.md` (`KI-001`, `KI-002`): Docker/local Supabase CLI is not running and `.env.local` external Supabase/Razorpay credentials are not set yet, so live PostgreSQL RLS execution against a Supabase instance has not been executed in this environment.

## Next Recommended Task
1. Connect a Supabase project (or start local Supabase via Docker) in `.env.local` and apply `supabase/migrations/*.sql`.
2. Execute live PostgreSQL RLS cross-tenant isolation integration tests and end-to-end authenticated user flows (Onboarding → Lead CRM → Consent → Exam → Proctoring Review → Scholarship → Batch → Fees).
3. Expand interactive CRUD UI forms inside `/admin`, `/teacher`, `/parent`, and `/super-admin` portals backed by the existing `/api/v1/*` routes.
