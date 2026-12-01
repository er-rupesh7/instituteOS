# CoachHub / InstituteOS — Product & Technical Gap Analysis

> **Audit Date**: 2026-12-01  
> **Repository**: `https://github.com/er-rupesh7/instituteOS.git` (`main` @ `d3e334b`)  
> **Direction Correction**: Pivot primary UX and roadmap from a **SaaS product-selling website** to an **Institute-First Operating Platform** serving an actual coaching institute (Director/Head, Management Employees, Teachers, Students, Parents) while retaining strict multi-tenant database isolation for future multi-institute expansion.

---

## 1. Executive Summary of Audit Findings

The existing codebase has a **strong multi-tenant backend, security, domain-engine, and manual-payment foundation**, but its **public user experience, navigation hierarchy, portal completeness, and database schema for public institute content** are currently framed around selling SaaS software rather than operating an actual coaching institute.

| Area | Current State | Target Institute-First State | Gap Severity |
|---|---|---|---|
| Root `/` Landing Page | SaaS marketing page ("Run Your Entire Coaching Institute...", "Register Your Institute", links to `/admin`, `/teacher`, `/super-admin`) | Public coaching institute website (Intro, Why Us, Courses/Batches, Faculty, Toppers, Upcoming Tests, Announcements, Testimonials, Enquiry, Contact, Student/Parent-first login) | **High** |
| Login & Auth Entry | Staff login prominent in header; `/onboarding` promoted; OTP login always redirects to `/student`; Staff login always redirects to `/admin` | Prioritized **1. Student Login, 2. Parent Login, 3. Management Login (secondary)**; role-aware post-login routing to `/student`, `/parent`, `/teacher`, `/management`, `/admin`, `/super-admin` | **High** |
| Portal Coverage | `/admin`, `/teacher`, `/student`, `/parent`, `/super-admin` exist; `/management` missing; `/teacher` is static cards; live exam `[attemptId]` hits `notFound()` | All 6 portals functional and backed by APIs/DB (`/student`, `/parent`, `/teacher`, `/management`, `/admin`, `/super-admin`) | **High** |
| Public Institute Content Data | `website_pages` single `content_json` blob; `demo-academy` hardcoded fallback courses | Structured tables (`faculty_members`, `topper_achievements`, `testimonials`, `announcements`, `public_courses`) editable from `/admin` / `/management` | **Medium** |
| Database & RLS Hardening | 5 migrations with solid `organization_id` RLS; `organizations_insert` allows any `auth.uid()` | Restrict `organizations` creation to `super_admin` / server onboarding; add `management`/`director` role alignment and missing write/insert policies where appropriate | **Medium** |
| Manual Payment System | Functional domain logic, APIs, private proof URLs, Student/Parent & Admin UIs | Add printable/downloadable verified fee receipt generation (`fee-receipts` bucket) | **Low** |
| Branding & Env Checks | `config/institute.config.json` + DB override resolver works; `isSupabaseConfigured()` duplicates `validateEnvironment()` | Consolidate on `validateEnvironment()`, brand login pages dynamically, update default `config/institute.config.json` and `messages/{en,hi,mr}.json` to institute-first copy | **Medium** |

---

## 2. Route-by-Route & Page Audit

| Route | Current Implementation | Status | Gaps Identified |
|---|---|---|---|
| `/[locale]` (`src/app/[locale]/page.tsx`) | Displays 14-stage SaaS pitch, "Register Your Institute" CTA, `/demo-academy` link, and cards linking directly to Admin/Teacher/Student/Parent/Super-Admin portals | **Misaligned (SaaS Pitch)** | Must become the actual coaching institute's public homepage with all 11 required sections and Student/Parent-prioritized login entry points. |
| `/[locale]/[orgSlug]` (`(public)/[orgSlug]/page.tsx`) | Microsite with enquiry form and 3 fallback courses | **Partial** | Duplicates root `/` purpose for multi-institute slug routing; lacks Faculty, Toppers, Upcoming Tests, Announcements, Testimonials, and Contact sections. |
| `/[locale]/login/otp` | Phone OTP form (`signInWithOtp` / `verifyOtp`) | **Functional (Incomplete UX)** | Hardcodes `router.push("/student")`; does not distinguish Student vs Parent; lacks institute branding/logo. |
| `/[locale]/login/staff` | Email/password login form | **Functional (Incomplete UX)** | Hardcodes `router.push("/admin")`; links prominently to `/onboarding` ("Register new institute"); does not route Teachers to `/teacher` or Management to `/management`. |
| `/[locale]/onboarding` | Public self-serve SaaS tenant signup form | **SaaS Funnel** | Should NOT be linked as primary CTA on the institute homepage; move to internal `/super-admin` provisioning or secondary SaaS mode flag. |
| `/[locale]/admin` | Live DB overview + `AdminOperationsClient` (Payment verification, UPI/bank setup, Branding, Student registration, Invoices, Leads table) | **Functional (Partial)** | Missing interactive UI tabs for Proctoring Review, Scholarship Approvals, Batch Allocation, Faculty/Toppers/Website CMS, and Lead stage updates. |
| `/[locale]/management` | Does not exist | **Missing** | Required separate portal for institute management employees (counselling, admissions, fee desk, attendance monitoring, announcements). |
| `/[locale]/teacher` | 4 static descriptive cards linking to `/login/staff` | **Placeholder** | Needs real authenticated teacher workspace: Question Bank CRUD, Test Builder, DPP Generator, Attendance Marking, Remedial Mentoring. |
| `/[locale]/student` | Live `ManualPaymentCenter` + static cards for Tests, DPPs, Progress | **Partial** | Needs live assigned/upcoming tests list, DPP submission runner, scorecards, attendance view, and remedial task list. |
| `/[locale]/student/exam/[attemptId]` | Renders `ExamRunnerClient` only for `demo-preview`; all other IDs return `notFound()` | **Preview Only** | Must hydrate real `test_attempts` via authenticated server load / `/api/v1/attempts/start` and wire camera snapshot capture + offline retry queue. |
| `/[locale]/parent` | Live `ManualPaymentCenter` + static cards for Consent & Attendance | **Partial** | Needs interactive Guardian Consent grant/revoke UI, child attendance calendar, child test scorecards, and remedial visibility. |
| `/[locale]/super-admin` | Strict `resolveSuperAdminContext()` + `SuperAdminDashboardClient` | **Functional** | Works as platform control center; keep strictly isolated from institute UI and public homepage. |

---

## 3. API Route Audit

| Endpoint | Backing Implementation | Status | Gaps |
|---|---|---|---|
| `GET /api/v1/health` | `validateEnvironment()` + `paymentProvider` | **Functional & Tested** | None. |
| `GET/PUT /api/v1/branding` | Deployment JSON + `organization_branding` DB | **Functional & Tested** | Needs dynamic domain/host resolution support for custom domains. |
| `GET/POST /api/v1/payments/settings`, `manual`, `[paymentId]/verify`, `proof-upload-url` | Real Supabase DB + `ManualPaymentProvider` + private `payment-proofs` signed URLs + audit logs | **Implemented (Not Live-DB Tested)** | Add verified fee receipt generation (`fee-receipts` bucket). |
| `GET/POST /api/v1/fees/invoices` | Real Supabase DB + scholarship discount calculation | **Implemented (Not Live-DB Tested)** | Add installment schedule breakdown & overdue tracking. |
| `GET/POST /api/v1/students` | Real Supabase DB + audit log | **Implemented (Not Live-DB Tested)** | Add `PATCH` for profile/guardian linking and lead-to-student conversion endpoint. |
| `GET/POST /api/v1/crm/leads` | Public enquiry insert (rate-limited) + staff read | **Implemented (Not Live-DB Tested)** | Missing `PATCH /api/v1/crm/leads/[leadId]` for stage updates & activity logging. |
| `GET/POST /api/v1/consent` | Guardian link verification + `consent_records` + audit | **Implemented (Not Live-DB Tested)** | Add `PATCH`/`POST` revocation flow. |
| `GET/POST /api/v1/questions`, `tests`, `attempts/start`, `answers`, `submit` | Real Supabase DB + isolated `question_answer_keys` + pure `evaluateAttempt` + leveling + weak topics + scholarships | **Implemented (Core Engine Tested)** | Missing `GET /api/v1/attempts/[attemptId]` resume loader for `/student/exam/[attemptId]` and `subjects`/`topics` CRUD routes. |
| `POST /api/v1/proctoring/events`, `upload-url`, `[attemptId]/review` | Real Supabase DB + private `proctoring-snapshots` | **Implemented (Not Live-DB Tested)** | Missing `GET /api/v1/proctoring/queue` for Admin review UI with signed snapshot URLs. |
| `POST /api/v1/scholarships/[awardId]/decision` | Integrity-gated approval/adjustment + audit | **Implemented (Not Live-DB Tested)** | Missing `GET /api/v1/scholarships` list route for Admin UI. |
| `GET/POST /api/v1/batches`, `attendance`, `dpps` | Real Supabase DB | **Implemented (Not Live-DB Tested)** | Missing `POST /api/v1/batches/enroll`, `GET /api/v1/attendance`, `POST /api/v1/dpps/[dppId]/submit`, and `/api/v1/remedial`. |
| `/api/v1/super-admin/*` | Strict `resolveSuperAdminContext()` + real DB queries | **Implemented (Auth Guard Tested)** | Needs integration test against live PostgreSQL. |
| `POST /api/v1/orgs/onboard` | Creates owner user + org + branding + policies | **Implemented (Not Live-DB Tested)** | Should be gated behind `super_admin` or explicit `ALLOW_PUBLIC_ORG_ONBOARDING` flag for institute-first mode. |

---

## 4. Database Migrations & RLS Audit

Inspected `supabase/migrations/202612010001..0005.sql`:
1. **Strengths**:
   - Every tenant table has `organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE` and RLS enabled.
   - `question_answer_keys` is physically separated with staff-only RLS.
   - `fee_payments` enforces `status = 'pending_verification' AND verified_by IS NULL` on student/parent inserts and prevents duplicate UTRs via partial unique index.
   - `storage.objects` policies enforce `<org_id>/...` path isolation on `payment-proofs`, `proctoring-snapshots`, `student-documents`, and `branding-assets`.
2. **Issues / Gaps**:
   - `organizations_insert` policy in `0001` (`WITH CHECK (auth.uid() IS NOT NULL)`) is overly permissive if a student/parent calls PostgREST directly; should be restricted to `public.is_super_admin()` (since `/api/v1/orgs/onboard` uses the server admin client when enabled).
   - Missing structured public website CMS tables (`faculty_members`, `topper_achievements`, `testimonials`, `announcements`, `public_courses`) needed for the institute homepage.
   - Missing `director` / `management` role clarity in `organization_memberships.role` (`CHECK (role IN ('owner', 'director', 'admin', 'management', 'teacher', 'counsellor', 'student', 'parent'))` or explicit role mapping).
   - `student_weak_topics`, `dpp_submissions`, and `attempt_answers` rely on server-side admin client for writes; adding explicit scoped RLS `INSERT`/`UPDATE` policies provides defense-in-depth.

---

## 5. Authentication, Branding, Payment & Responsive UI Audit

- **Auth & RBAC (`src/lib/auth/`)**: `rbac.ts`, `tenant.ts`, and `super-admin.ts` cleanly isolate `super_admin` from institute staff and validate `organization_memberships` server-side. Gap: Post-login role resolver endpoint (`/api/v1/auth/me` or post-login redirect logic) is missing, so login pages hardcode `/student` and `/admin`.
- **Branding (`config/institute.config.json` & `src/lib/branding/`)**: Precedence (`System < JSON < DB`) works cleanly and is unit-tested, **but** `config/institute.config.json` and `messages/{en,hi,mr}.json` still default to SaaS copy ("CoachHub — Multi-Tenant Operating System") instead of an actual institute identity, and `src/lib/supabase/browser.ts` (`isSupabaseConfigured`) duplicates `validateEnvironment()` in `src/lib/env.ts` without placeholder detection.
- **Payment Workflow**: Manual UPI/bank workflow is clean and gateway-free. Needs printable/downloadable fee receipts (`fee-receipts`) and installment schedule UI.
- **Responsive UI**: Verified by Playwright across `360px`, `390px`, `768px`, `1024px`, `1366px` with zero horizontal overflow (`e2e/responsive.spec.ts`). Will be re-verified after reorganizing `/` and adding `/management`.
