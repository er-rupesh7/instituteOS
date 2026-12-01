# CoachHub — Implementation Plan

## Execution Methodology
CoachHub is built incrementally in vertical, verified milestones. Each milestone includes database schema/RLS, Zod validators, domain logic, API routes, responsive UI (`360px`–`1366px`, `en`/`hi`/`mr`), automated tests (Vitest + Playwright), and documentation updates.

---

## Milestone 0: Architecture & Project Initialization
- **Deliverables**:
  - `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/KNOWN_ISSUES.md`
  - `.agents/rules/` (`architecture.md`, `coding-standards.md`, `database-security.md`, `responsive-design.md`, `testing.md`)
  - Next.js App Router + TypeScript strict + Tailwind CSS + ESLint + `next-intl` (`en`, `hi`, `mr`) + Vitest + Playwright + Git initialization + `.env.example`

## Milestone 1: Database Schema, RLS & Multi-Tenant Core
- **Deliverables**:
  - SQL migrations under `supabase/migrations/` covering all 22 modules, RLS helper functions, strict tenant isolation policies, answer-key separation (`question_answer_keys`), and private storage buckets.
  - Typed Supabase helpers (`browser.ts`, `server.ts`, `admin.ts`, `middleware.ts`).
  - Tenant resolution & RBAC authorization utilities (`src/lib/auth/tenant.ts`, `src/lib/auth/rbac.ts`).
  - Audit logger (`src/lib/security/audit.ts`) and rate limiter (`src/lib/security/rate-limit.ts`).
  - Unit & RLS contract verification tests.

## Milestone 2: Authentication, Responsive Portal Shells & i18n
- **Deliverables**:
  - Staff Email/Password login & registration + Institute Onboarding flow.
  - Student/Parent Phone OTP login flow.
  - Responsive layouts for Public, Admin, Teacher, Student, Parent, and Super Admin portals (`360px`, `390px`, `768px`, `1024px`, `1366px`).
  - Locale switcher (`en`, `hi`, `mr`) with complete base translation dictionaries.
  - Playwright responsive layout & overflow verification across all 5 viewports.

## Milestone 3: Public Microsite, Lead CRM & Guardian Consent
- **Deliverables**:
  - Dynamic org microsite `/[orgSlug]` with configurable sections and enquiry form.
  - Lead pipeline & activity logging API (`/api/v1/crm/leads`).
  - Guardian linking & verifiable consent capture (`/api/v1/consent`) with policy version tracking.

## Milestone 4: Question Bank, Test Builder & Online Exam Engine
- **Deliverables**:
  - Question bank CRUD with `question_answer_keys` isolation.
  - Test builder with sections, marking rules, shuffle settings, and proctoring configuration.
  - Server-authoritative exam runner (`/student/exam/[attemptId]`): deterministic seeded shuffle, server countdown, offline-resilient autosave, idempotent submit, and pure TypeScript server-side scoring engine (`src/lib/domain/scoring.ts`).
  - Comprehensive scoring & exam state machine unit tests.

## Milestone 5: Proctoring, Leveling & Versioned Scholarship Engine
- **Deliverables**:
  - Pre-exam camera/device check + compressed snapshot signed URL upload & retry queue + tab/fullscreen event logging.
  - Admin proctoring review queue (never auto-penalizing).
  - Level Assignment Engine (`A+`–`D`) (`src/lib/domain/leveling.ts`).
  - Versioned Scholarship Engine (`src/lib/domain/scholarship.ts`) with integrity gate, admin approval/override, and audit logging.

## Milestone 6: Academic Operations & Weak-Student Remedial Loop
- **Deliverables**:
  - Batch management & student allocation.
  - Daily attendance marking & parent summary view.
  - DPP generator & student completion tracking.
  - Automated weak-topic detection & remedial plan builder (`src/lib/domain/remedial.ts`).

## Milestone 7: Manual Payments, White-Label Branding & Super Admin Control Center
- **Deliverables**:
  - `PaymentProvider` abstraction with `ManualPaymentProvider` (`pending_verification` -> admin `received`/`rejected`), institute UPI/bank settings, private `payment-proofs` storage, duplicate UTR & idempotency guards, and partial/overpayment ledger calculations.
  - White-label branding system (`config/institute.config.json` + `organization_branding` DB overrides with strict precedence).
  - Strict Super Admin control center (`/super-admin` & `/api/v1/super-admin/*`) isolated via `platform_admins` for tenant lifecycle, SaaS plans, platform metrics, global settings, and audit logs.
  - Credential-free Supabase setup documentation (`docs/SUPABASE_SETUP.md`, `docs/PAYMENT_WORKFLOW.md`, `docs/WHITE_LABEL_SETUP.md`).
  - Future Milestone 8: Online payment gateway adapter (`PaymentProvider` implementation), notification dispatchers, and interactive Teacher CRUD forms.
