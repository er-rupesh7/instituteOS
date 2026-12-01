# CoachHub / InstituteOS — Engineering Progress Log

## Current Status
- **Repository**: Connected to `https://github.com/er-rupesh7/instituteOS.git` (`main` branch).
- **Latest Completed Phase**: **Phase 2 — Institute Public Website and Dynamic Page Builder** (Verified via Vitest + Playwright + TypeScript + ESLint + Next.js Build).
- **Date**: 2026-12-01

---

## Feature & Verification Matrix (Honest Status)

### 1. Implemented and Tested (Verified via Vitest + Playwright + Build)
- **Institute Public Website (`/`, `/[orgSlug]`, `/api/v1/public-site`)**:
  - Replaced SaaS marketing homepage with an actual institute website (`InstitutePublicSite.tsx`) rendering configurable sections, prioritized **Student Login** & **Parent Login**, smaller secondary **Management & Faculty Login**, and expanded **Admission Enquiry** (`PublicEnquiryForm.tsx` capturing student, guardian, course, class, and enquiry source).
- **Dynamic Homepage Builder & Versioning (`src/lib/website/sections.ts`, `WebsiteBuilderClient.tsx`, `/admin/website`)**:
  - Unit & E2E tested (`website.test.ts`, `responsive.spec.ts`): all 10 reusable section types (`hero`, `text_image`, `faculty_grid`, `course_cards`, `topper_grid`, `testimonials`, `announcement_banner`, `admission_cta`, `contact_section`, `gallery`), drag-and-drop & arrow reordering, show/hide toggles, live draft preview, draft/publish versioning, and cross-tenant edit denial.
  - Enforces explicit `publicationConsentGranted` permission before publishing topper results/photos or testimonials (`cmsTopperSchema`, `cmsTestimonialSchema`, DB `CHECK`, and RLS).
- **White-Label Branding System (`config/institute.config.json`, `src/lib/branding/*`)**:
  - Unit & E2E tested (`branding.test.ts`, `responsive.spec.ts`): `SYSTEM_DEFAULT_BRANDING < config/institute.config.json < organization_branding (DB)`.
- **Admission Enquiry CRM (`POST /api/v1/crm/leads`, `PATCH /api/v1/crm/leads`)**:
  - Unit tested with mocked Supabase (`website.test.ts`): creates lead + `ENQ-...` tracking code + initial `lead_activities` entry + staff in-app `notifications`.
- **Role-Aware Auth & `/management` Portal**:
  - Consolidated `isSupabaseConfigured()` to `validateEnvironment()`, added `director` & `management` roles, `GET /api/v1/auth/me`, `/management` portal, and role-based post-login redirects in `/login/otp` and `/login/staff`.
- **Existing Verified Foundations**:
  - Scoring, leveling, scholarship, remedial engines (`scoring.test.ts`, `engines.test.ts`)
  - Manual payment verification & invoice ledger (`payments.test.ts`, `ManualPaymentCenter`, `AdminOperationsClient`)
  - RBAC, Super Admin separation, rate limiting, private proof path guard, env validation (`security.test.ts`).
- **Playwright Responsive & E2E Suite (`e2e/responsive.spec.ts`)**:
  - 9/9 tests passed (6.3s): HTTP 200 and zero horizontal overflow across `360px`, `390px`, `768px`, `1024px`, `1366px` on all 14 routes + root `/` institute homepage verification + Website Builder section add/preview + Exam Runner preview + `/api/v1/branding` & `/api/v1/public-site`.

### 2. Implemented (Code Complete) — Not Integration-Tested Against Live PostgreSQL
- **Supabase SQL Migrations (`0001`–`0006`) & `seed.sql`**:
  - Including `202612010006_institute_public_cms_and_hardening.sql` (`website_page_versions`, `public_courses`, `faculty_members`, `topper_achievements`, `testimonials`, `announcements`, `organizations_insert` tightened to `is_super_admin()`, `director`/`management` roles, and expanded `leads` columns).
  - Pending live PostgreSQL execution once Supabase credentials are added (`docs/SUPABASE_SETUP.md`).
- **Database-Backed Website & Portal Mutations**:
  - `/api/v1/website/pages`, `/api/v1/website/items`, `/api/v1/website/upload-url`, `/api/v1/auth/me`, `/management`, `/admin/website` — ready for live DB once `.env.local` is populated.

### 3. Development-Mode / Unconfigured-Credential Behavior
- When Supabase credentials are missing/placeholders, `/` renders the deployment branding and default sections from `config/institute.config.json` with a clear setup notice, while `/api/v1/website/*` and `/api/v1/crm/leads` return `503 SUPABASE_NOT_CONFIGURED` instead of pretending writes succeeded.

### 4. Next Recommended Phase (Waiting for Instruction)
- **Phase 3**: Interactive `/teacher` portal (Question Bank, Test Builder, DPP Generator, Attendance, Remedial Mentor) and live `/student` + `/student/exam/[attemptId]` workflows.

---

## Latest Verification Run
- `npm run typecheck`: Passed (0 errors)
- `npm run lint`: Passed (0 errors, 0 warnings)
- `npm run test`: Passed — 8 test files, 29 tests
- `npm run build`: Passed — 31/31 routes compiled
- `npm run test:e2e`: Passed — 9/9 Playwright tests (6.3s)
