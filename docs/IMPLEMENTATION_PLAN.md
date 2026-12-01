# CoachHub / InstituteOS — Phased Implementation Plan (Institute-First)

> **Principle**: Preserve all existing tested engines, migrations (`0001`–`0005`), manual payment verification, white-label branding, and Super Admin isolation. Realign public UX to an **Institute Operating Platform** and complete each portal incrementally with tests and documentation updates.

---

## Completed Baseline (Milestones 0–7 Foundation)
- Next.js 15 App Router, TypeScript strict, Tailwind CSS, `next-intl` (`en`, `hi`, `mr`), Vitest, Playwright, GitHub remote (`origin/main`).
- Migrations `0001`–`0005` + `seed.sql` (multi-tenant schema, RLS, isolated `question_answer_keys`, private storage buckets).
- Pure domain engines (`scoring`, `leveling`, `scholarship`, `remedial`, `payments/ledger`, `branding/resolver`).
- Manual payment submission + admin verification + private `payment-proofs` signed URLs.
- White-label `config/institute.config.json` + DB `organization_branding` precedence.
- Strictly isolated `/super-admin` APIs and UI.

---

## Next Phased Execution Roadmap

### Phase A (Next Task upon Approval): Schema Hardening, Public Institute Website & Login Realignment
- **Migration `0006`**:
  - Add `public_courses`, `faculty_members`, `topper_achievements`, `testimonials`, `announcements` tables with `organization_id` and public-read / admin-write RLS.
  - Extend `organization_memberships.role` check to include `director` and `management`.
  - Tighten `organizations_insert` RLS policy to `is_super_admin()` only.
  - Update `supabase/seed.sql` with realistic sample institute courses, faculty, toppers, upcoming tests, announcements, and testimonials.
- **Auth & Role Routing**:
  - Consolidate `isSupabaseConfigured()` callers to `validateEnvironment()`.
  - Add `GET /api/v1/auth/me` returning verified role + target portal (`/student`, `/parent`, `/teacher`, `/management`, `/admin`, `/super-admin`).
  - Update `/login/otp` (Student & Parent primary flows) and `/login/staff` (secondary Management/Director/Teacher flow) with dynamic institute branding and role-based redirects.
  - Remove `/onboarding` from public homepage CTAs; keep `/super-admin` provisioning intact.
- **Root `/` Public Institute Website & `/management` Portal**:
  - Rebuild `/[locale]/page.tsx` and `/[orgSlug]` around a shared `InstituteHomeView` component displaying all 11 required institute sections (Intro, Why Choose Us, Courses & Batches, Faculty, Toppers & Results, Upcoming Tests, Announcements, Testimonials, Admission Enquiry, Contact Info, and Student/Parent-first Login entry points).
  - Create `/[locale]/(portals)/management/page.tsx` for management employees (Leads CRM stage updates, student registration, fee desk, announcements, attendance overview).
- **Verification**: Vitest + Playwright responsive (`360px`–`1366px`) + `typecheck` + `lint` + `build`.

### Phase B: Interactive Teacher & Student Academic Portals
- Build interactive UI modules inside `/teacher` wired to `/api/v1/questions`, `/api/v1/tests`, `/api/v1/dpps`, `/api/v1/attendance`, and `/api/v1/remedial`.
- Hydrate live `/student` dashboard (assigned tests, DPPs, published scorecards, remedial tasks) and live `/student/exam/[attemptId]` from `GET /api/v1/attempts/[attemptId]` + camera snapshot capture retry queue.

### Phase C: Parent Consent, Proctoring Review, Scholarships & Fee Receipts
- Interactive Guardian Consent grant/revoke UI in `/parent`, child attendance & scorecard views.
- Admin Proctoring Review queue (signed `proctoring-snapshots` viewer + Clear/Flag), Scholarship Approval UI, Batch Allocation UI, and Website CMS editor in `/admin`.
- Verified fee receipt generation stored in private `fee-receipts` bucket.

### Phase D: Live Supabase Integration & Production Readiness
- Connect Supabase credentials in `.env.local`, apply migrations `0001`–`0006` + `seed.sql`, and execute live PostgreSQL cross-tenant RLS isolation tests and full authenticated Playwright E2E flows.
- Defer SaaS marketing site & online payment gateways to a separate future phase.
