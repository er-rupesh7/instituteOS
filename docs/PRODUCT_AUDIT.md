# CoachHub / InstituteOS — Comprehensive Product & UX Audit (Phase 2.5)

> **Audit Date**: 2026-12-01  
> **Scope**: Public Website, Auth Flows, `/student`, `/parent`, `/teacher`, `/management`, `/admin`, `/admin/website`, `/super-admin`, Branding, Manual Payments, Database Migrations & RLS.

---

## 1. Executive Summary

The platform's multi-tenant PostgreSQL schema, pure scoring/leveling/scholarship engines, manual payment ledger, white-label branding precedence, and dynamic homepage builder backend are architecturally strong. However, inspecting the application from the perspective of an institute director, management employee, teacher, parent, and student revealed concrete UI/UX gaps, dead navigation links, missing sign-out/loading states, and backend APIs not yet surfaced in portal UIs.

---

## 2. Ten-Point Product Inspection Findings

### 2.1 Pages That Are Only Placeholders
- **`/[locale]/teacher` (`src/app/[locale]/(portals)/teacher/page.tsx`)**: Static 4-card page describing API endpoints (`POST /api/v1/questions`, etc.) without querying Supabase session/subjects/tests or showing signed-in teacher context. (Full Teacher Portal build is scoped for Phase 3.)
- **`/[locale]/student/exam/[attemptId]` (`src/app/[locale]/(portals)/student/exam/[attemptId]/page.tsx`)**: Only renders `demo-preview`; real `attemptId` UUIDs hit `notFound()`.
- **`/[locale]/student` & `/[locale]/parent`**: `ManualPaymentCenter` is functional, while Tests, DPPs, Scorecards/Remedial (`student`) and Consent/Attendance (`parent`) are summary cards without interactive records yet.

### 2.2 Buttons That Do Not Perform Real Actions
- **Website Builder `Live Preview` tab**: Renders simple box summaries rather than a true visual preview of the page layout.
- **Website Builder CMS lists (`Courses`, `Faculty`, `Toppers`, `Announcements`)**: Items render in read-only lists with no `Delete` or `Unpublish` button wired, even though `POST /api/v1/website/items` supports `operation: "delete"`.
- **Admin Dashboard Sidebar (`#proctoring`, `#scholarships`)**: Clicking these sidebar items scrolls nowhere because no `#proctoring` or `#scholarships` panels exist on `/admin`.

### 2.3 Forms That Do Not Save Data / Lack Feedback
- **`AdminOperationsClient` forms** (`Save Payment Settings`, `Save Branding`, `Admit Student`, `Create Invoice`) lacked loading/submitting button states (`disabled={submitting}`), inline validation hints, and post-submit list feedback for newly created invoices.
- **`WebsiteBuilderClient` CMS forms** (`addCourse`, `addFaculty`, `addTopper`, `addAnnouncement`) lacked loading/disabled submit states and error recovery feedback when fields fail Zod validation.

### 2.4 Mock / Sample Data vs Real Data
- **`/student/exam/demo-preview`**: Uses static `PREVIEW_QUESTIONS` intentionally for previewing the exam runner UI; clearly labeled *"Exam Runner Preview"*.
- **Unconfigured Supabase State**: Public site (`/`) and `/student` / `/parent` / `/admin` / `/management` / `/super-admin` honestly show Setup/Configuration notices instead of faking DB records.

### 2.5 Missing Navigation
- **No `Sign Out` button** in `PortalShell` (`nav.signOut` existed in `messages/*.json` but was never wired to `supabase.auth.signOut()`).
- **No `"Institute Home"` link** in `PortalShell` header/sidebar to return cleanly to `/`.
- **Active link highlighting bug** in `PortalShell`: `pathname === item.href` failed on anchor links (`/admin#operations`, `/student#fees`) and sub-routes.
- **No direct link from `/admin` `AdminOperationsClient` header/tabs to `/admin/website`** outside the sidebar.

### 2.6 Inconsistent UI & Visual Hierarchy
- **Identical Portal Shells**: `/student`, `/parent`, `/teacher`, `/management`, `/admin`, and `/super-admin` all shared the exact same generic `bg-slate-50` + `bg-blue-50` styling, with no visual distinction between:
  - Public Institute Website (warm academic editorial identity)
  - Student Portal (motivating, energetic focus)
  - Parent Portal (calm, reassuring, transparent)
  - Director / Admin Dashboard (powerful operational command view)
- **Missing Loading Skeletons**: No `loading.tsx` routes or skeleton UI primitives existed for SSR/portal transitions.
- **Missing Student List in `/admin` `Students & Invoices` tab**: Admins could register a student but could not see the admitted student roster table or created invoices in that tab.

### 2.7 Broken or Incomplete User Journeys
- **Lead Stage Progression**: Public leads appear in `/management` and `/admin`, and `PATCH /api/v1/crm/leads` exists, **but neither `/management` nor `/admin` has UI controls to move a lead from `new` → `contacted` → `test_scheduled` → `enrolled`**.
- **Teacher Login Experience**: Signing in as a teacher routes to `/teacher`, which still showed a `"Sign in as Teacher / Admin"` button even after signing in.
- **Local Diagnostics Middleware Collision**: `/__local/diagnostics` (outside `[locale]`) would be intercepted by `next-intl` middleware unless explicitly bypassed in `src/middleware.ts`.

### 2.8 Duplicate or Conflicting Implementations
- **`isSupabaseConfigured()` (`src/lib/supabase/browser.ts`) vs `validateEnvironment()` (`src/lib/env.ts`)**: Consolidated in Phase 2, while `ManualPaymentCenter` / `AdminOperationsClient` still need uniform loading/error alert components.
- **`src/app/[locale]/page.tsx` vs `src/app/[locale]/(public)/[orgSlug]/page.tsx`**: Both cleanly share `InstitutePublicSite.tsx` now (no duplication).

### 2.9 Security & Tenant-Isolation Gaps
- **`/onboarding` (`src/app/[locale]/(auth)/onboarding/page.tsx`) & `POST /api/v1/orgs/onboard`**: Still publicly accessible as a route even though the platform pivoted to Institute-First mode (should only operate when `ALLOW_PUBLIC_ORG_ONBOARDING=true` or via `/super-admin`).
- **Missing `storage.objects` `DELETE` policy** for `branding-assets` if admins replace/remove website photos (upload/update covered; verify cleanup safety).
- **Local Developer Control Center (`/__local/diagnostics`)**: Must enforce `NODE_ENV === "development"` in **both** `src/middleware.ts` AND every `/__local/*` page + `/api/__local/*` route, returning strict HTTP `404` in production and stripping all secrets/PII.

### 2.10 Features Existing in Code But Not Accessible Through UI
The following backend APIs are implemented and Zod-validated, **but lack UI triggers**:
1. `PATCH /api/v1/crm/leads` (lead stage updates & follow-up notes) — *fixed in Phase 2.5 in `/management`!*
2. `POST /api/v1/website/items` `operation: "delete"` & unpublish toggle — *fixed in Phase 2.5 in `WebsiteBuilderClient`!*
3. `POST /api/v1/proctoring/[attemptId]/review` (Admin proctoring review) — *Phase 4*
4. `POST /api/v1/scholarships/[awardId]/decision` (Admin scholarship approval) — *Phase 4*
5. `POST /api/v1/questions`, `POST /api/v1/tests`, `POST /api/v1/dpps`, `POST /api/v1/attendance` — *Phase 3 (Teacher Portal)*
6. `GET /api/v1/consent` / `POST /api/v1/consent` (Guardian consent UI) — *Phase 4*
7. `GET/POST /api/v1/batches` — *Phase 4*
8. `PUT /api/v1/super-admin/plans` & `PUT /api/v1/super-admin/settings` — *can be surfaced cleanly in `/super-admin`*

---

## 3. Database Migration vs Code Comparison

| Migration File | Status | Notes |
|---|---|---|
| `202612010001_core_tenancy_rbac.sql` | Authored (Not yet applied to live DB in workspace) | Core orgs, branches, sessions, profiles, memberships, SaaS plans/subs, RLS helpers, storage buckets |
| `202612010002_crm_consent_students.sql` | Authored | `website_pages`, `leads`, `lead_activities`, `students`, `guardians`, `student_guardians`, `consent_records` |
| `202612010003_assessment_proctoring.sql` | Authored | `subjects`, `topics`, `questions`, isolated `question_answer_keys`, `tests`, `test_attempts`, `attempt_answers`, `attempt_results`, `proctoring_*` |
| `202612010004_leveling_scholarships_academics_fees.sql` | Authored | Level/scholarship policies & awards, weak topics, remedial plans, batches, attendance, DPPs, fee plans/invoices/payments, notifications, `audit_logs` |
| `202612010005_manual_payments_branding_superadmin.sql` | Authored | `organization_branding`, `institute_payment_settings`, `fee_payments` manual UTR constraints, `platform_settings`, `storage.objects` RLS |
| `202612010006_institute_public_cms_and_hardening.sql` | Authored | `director`/`management` roles, `organizations_insert` hardened to `is_super_admin()`, `website_page_versions`, `public_courses`, `faculty_members`, `topper_achievements`, `testimonials`, `announcements`, expanded `leads` |
| `202612010007_local_diagnostics_rpc.sql` | Added in Phase 2.5 | Least-privileged read-only `get_schema_diagnostics()` RPC restricted strictly to `service_role` |
