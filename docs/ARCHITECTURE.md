# CoachHub — System Architecture Specification

> **Status**: Living Source of Truth (v2.0 — Institute-First Direction)
> **Last Updated**: 2026-12-01
> **Target Stack**: Next.js (App Router), TypeScript (strict), Tailwind CSS, shadcn/ui, Supabase (PostgreSQL, Auth, Storage, Realtime), Zod, React Hook Form, TanStack Query, Zustand (scoped), Recharts, next-intl, Vitest, Playwright, Vercel.

---

## 1. Vision and Goals

### 1.1 Product Vision
CoachHub / InstituteOS is an **Institute Operating Platform** designed first and foremost to run a real coaching academy (Director/Head, Management Employees, Teachers, Students, Parents) end to end — while preserving strict multi-tenant PostgreSQL isolation underneath so additional institutes can be hosted later without architectural rewrites.

```text
Public Institute Website (/) → Enquiry / Admission Test Registration →
Parent Consent → Online Proctored Test → Server Evaluation & Leveling →
Scholarship Approval → Student Admission → Batch Allocation → Classes →
DPPs → Attendance → Manual Fee Verification → Progress & Parent Reports
```

**Important Scope Boundary**: The root application is **NOT** a SaaS product-selling website. Do not expose SaaS pricing funnels, product marketing copy, or self-serve tenant sales pages on `/`.

### 1.2 Primary Goals
1. **Institute-First Flagship Experience**: `/` renders the actual coaching institute's branded public website (introduction, why choose us, courses/batches, faculty, toppers/results, upcoming tests, announcements, testimonials, admission enquiry, contact details, and Student/Parent-first login entry points).
2. **Role-Separated Internal Portals**: Distinct, mobile-responsive workspaces for `/student`, `/parent`, `/teacher`, `/management`, `/admin` (Director/Head & Institute Admin), and strictly isolated `/super-admin`.
3. **Multi-Tenant Database Isolation**: Every record carries `organization_id` with PostgreSQL RLS so the same platform can serve one flagship institute today and multiple independent institutes later without mixing branding, students, academics, or finances.
4. **Exam Integrity & Fairness**: Server-authoritative timers, server-side scoring, isolated answer keys, resilient autosave, and human-reviewed proctoring (never auto-penalizing students from telemetry).
5. **Low-End Device & Network Resilience**: Mobile-first PWA usable at `360px` width on budget Android devices and slower networks, with `/api/v1/*` contracts ready for a future Expo / React Native app.
6. **Minor Privacy & Multilingual Accessibility**: Verifiable guardian consent, private Supabase Storage signed URLs, audit logging, and English (`en`), Hindi (`hi`), and Marathi (`mr`) via `next-intl`.

---

## 2. Business Architecture

### 2.1 Institute Operating Hierarchy & Future Multi-Institute Support
- **Primary Mode (Institute-First)**: A deployment serves the configured active institute at `/` (configured via `config/institute.config.json` + `DEFAULT_INSTITUTE_SLUG` + database `organization_branding` and public content tables).
- **Multi-Institute Support**: Additional institutes can be provisioned internally via `/super-admin` and accessed via `/[orgSlug]` or mapped `custom_domain`, with zero shared data leakage.
- **SaaS Sales / Marketing Site**: Deferred to a separate future surface; SaaS subscription tables (`saas_plans`, `saas_subscriptions`) remain in the schema for internal Super Admin governance only.

### 2.2 End-to-End Business Value Chain
1. **Acquisition (Public Website + Lead CRM)**: Institute publishes landing pages, courses, results, and enquiry/scholarship test registration forms. Leads flow into counselor pipelines with follow-ups and conversion tracking.
2. **Consent & Verification**: Before taking an online proctored admission test or storing documents, minors obtain verifiable parent/guardian consent (OTP/checkbox/timestamp/IP/policy version).
3. **Assessment & Evaluation**: Students take timed admission or periodic tests with question/option randomization, autosave, and snapshot/event proctoring. Server evaluates and computes scores.
4. **Placement & Financial Aid**: Level Engine classifies students (`A+`, `A`, `B`, `C`, `D`) against org-configurable thresholds. Scholarship Engine applies versioned slab rules to integrity-cleared attempts, queued for admin approval with audit trail.
5. **Enrollment & Operations**: Admission converts lead → student profile, allocates batch, creates fee ledger & installment schedule, tracks daily attendance, generates Daily Practice Problems (DPPs), detects weak topics, assigns mentors/remedial plans, and delivers parent progress reports.

---

## 3. Product Modules and Roles

### 3.1 Core Product Modules (22 Modules)

| # | Module | Key Capabilities | Primary Portal |
|---|---|---|---|
| 1 | Public Website Builder | Org microsite (`/[orgSlug]`), hero, courses, faculty, toppers, enquiry form | Public |
| 2 | Lead & Admission CRM | Enquiry capture, source tracking, counselor assignment, follow-up logs, pipeline stages | Admin / Counsellor |
| 3 | Parent & Camera Consent | Guardian OTP/consent capture, policy versioning, revocation & audit trail | Public / Parent / Student |
| 4 | Question Bank | Subject/chapter/topic taxonomy, MCQ/Multi-correct/Numerical/Assertion, difficulty, tags, LaTeX | Teacher / Admin |
| 5 | Test Builder | Blueprints, sections, marking schemes (+4/-1), shuffle flags, time limits, proctoring config | Teacher / Admin |
| 6 | Online Test Engine | Server timer/deadline, deterministic seeded shuffle, autosave, offline queue/retry, idempotent submit | Student |
| 7 | Proctoring System | Pre-test device/camera check, configurable snapshot intervals, private storage, tab/fullscreen logs, review queue | Student / Admin |
| 8 | Results & Analytics | Server-only scoring, rank/percentile, topic/subject accuracy, time-per-question | Student / Parent / Teacher / Admin |
| 9 | Level Assignment Engine | Org-configurable score/percentile bands mapping to `A+`, `A`, `B`, `C`, `D` | Admin |
| 10 | Scholarship Engine | Versioned slab rules, integrity-clear gate, manual overrides with reason & audit log | Admin |
| 11 | Batch Management | Batches per course/session, capacity, timetables, teacher assignment, student allocation | Admin / Teacher |
| 12 | Weak Student / Remedial | Automated topic mastery deficit detection, mentor assignment, remedial plans, retest tracking | Teacher / Admin |
| 13 | Attendance Management | Daily session attendance (Present/Absent/Late/Leave), parent alerts, percentage analytics | Teacher / Admin / Parent |
| 14 | Fees & Payments | Fee structures, scholarship deductions, installments, receipts, payment gateway webhooks, ledger | Admin / Parent |
| 15 | DPP Generator | Topic/level-targeted Daily Practice Problems, PDF/online delivery, completion tracking | Teacher / Student |
| 16 | Notifications | Multi-channel outbox (In-app, Email, SMS/WhatsApp adapters), templates, delivery logs | All |
| 17 | Student Portal | Tests, DPPs, results, remedial tasks, attendance, timetable, notifications | Student |
| 18 | Parent Portal | Child progress reports, consent management, attendance alerts, fee ledger & receipts | Parent |
| 19 | Teacher Portal | Question bank, tests, DPPs, attendance marking, remedial mentoring, batch analytics | Teacher |
| 20 | Org Admin Dashboard | CRM, admissions, batches, scholarships, proctoring review, fees, website builder, staff | Owner / Admin |
| 21 | Super Admin Dashboard | Tenant onboarding, SaaS subscriptions, usage quotas, feature flags, platform audit | Super Admin |
| 22 | SaaS Subscription & Billing | Plan catalog, org subscriptions, invoices, webhook verification, entitlement enforcement | Super Admin / Owner |

### 3.2 Roles & Permissions Matrix
All roles are stored in `organization_memberships` (and `platform_admins` for `super_admin`):
- `super_admin`: Platform-wide operator governance (`platform_admins` only). Strictly separated from institute admins; manages registered institutes, quotas, feature defaults, and platform audit logs.
- `owner` / `director`: Institute Head / Director with full authority within their `organization_id`, including staff roles, branding, payment settings, scholarship/level policy versions, and financial approvals.
- `admin`: Institute administrator handling day-to-day operations, admissions, proctoring review, scholarship approval, batches, manual payment verification, and website CMS.
- `management` / `counsellor`: Management employees & admission counselors operating `/management` (CRM leads, follow-ups, student registration, fee desk submissions, attendance monitoring, and public announcements).
- `teacher`: Operating `/teacher` (question bank, test builder, DPP generator, batch attendance marking, assigned student analytics & remedial mentoring).
- `student`: Operating `/student` and `/student/exam/[attemptId]` (assigned/open tests, DPPs, published results, attendance, remedial tasks, and manual fee submissions).
- `parent`: Operating `/parent` (linked via `student_guardians`; guardian consent grant/revocation, linked child's results, attendance, remedial progress, and manual fee submissions/history).

### 3.3 Public Entry & Login Hierarchy
- Root `/` is the institute's public homepage with institute introduction, why choose us, courses/batches, faculty, toppers, upcoming tests, announcements, testimonials, admission enquiry, contact information, and login links.
- Login entry points prioritize:
  1. **Student Login** (Primary — Phone OTP + Student access)
  2. **Parent Login** (Primary — Phone OTP + Guardian access)
  3. **Management / Staff Login** (Smaller secondary option leading to Director, Admin, Management Employee, and Teacher Email/Password authentication; post-login routing resolves exact role to `/admin`, `/management`, `/teacher`, or `/super-admin`).
- Public self-serve SaaS onboarding (`/onboarding`) is removed from primary public CTAs and reserved for controlled operator provisioning.

---

## 4. System Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                          Clients (Browser / PWA)                        │
│   Public Microsite  │  Student / Parent (OTP)  │  Staff / Admin (Email) │
└──────────┬──────────────────────┬──────────────────────────┬────────────┘
           │ HTTPS                │ HTTPS                    │ HTTPS
           ▼                      ▼                          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Next.js App Router (Vercel Edge + Node)              │
│  - Middleware: Locale (en/hi/mr), Tenant resolution, Auth session check │
│  - Server Components: Initial authenticated data fetch (zero secrets)   │
│  - Route Handlers (/api/v1/*): Zod validation, Rate limit, RBAC, Audit  │
│  - Server Actions: Scoped UI mutations with server re-verification      │
└──────────┬──────────────────────┬──────────────────────────┬────────────┘
           │ PostgREST / SQL      │ Auth / JWT               │ Signed URLs
           ▼                      ▼                          ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         Supabase Platform                               │
│  - PostgreSQL + RLS: Strict org_id isolation via JWT + membership check │
│  - Supabase Auth: Phone OTP (Student/Parent), Email+Pass (Staff)        │
│  - Supabase Storage (Private Buckets): Proctoring snapshots, docs, PDFs │
│  - Supabase Realtime: Exam timer sync, live proctoring alerts, notices  │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.1 Key Architectural Boundaries
- **Never trust client `org_id`**: Every authenticated API route resolves the active organization from the user's verified `organization_memberships` record and the requested tenant context (route/header/active org cookie validated against DB membership).
- **Two-Layer Authorization**:
  1. Application Layer: Route handler / server helper verifies session, active membership, role permission, and resource ownership.
  2. Database Layer: PostgreSQL RLS enforces `organization_id` membership and role checks on every table so even a buggy query cannot leak cross-tenant rows.
- **Service Role Isolation**: `SUPABASE_SERVICE_ROLE_KEY` is strictly confined to server-only modules (`src/lib/supabase/admin.ts`) for privileged workflows (test scoring, webhook ingestion, platform provisioning, signed URL minting after explicit authorization checks).

---

## 5. Web Architecture

### 5.1 Next.js App Router Structure
```text
src/
├── app/
│   ├── [locale]/                      # en | hi | mr (via next-intl)
│   │   ├── page.tsx                   # Institute public homepage (branding + CMS sections + Student/Parent-first login)
│   │   ├── (public)/[orgSlug]/        # Multi-institute slug-scoped public website
│   │   ├── (auth)/                    # Prioritized Student/Parent OTP login + secondary Management/Staff login
│   │   ├── (portals)/
│   │   │   ├── student/               # Student portal + /student/exam/[attemptId] focus runner
│   │   │   ├── parent/                # Parent portal (consent, child progress, manual fees)
│   │   │   ├── teacher/               # Teacher workspace (questions, tests, DPPs, attendance, remedial)
│   │   │   ├── management/            # Management employees & counselors (CRM, admissions, fee desk, notices)
│   │   │   ├── admin/                 # Director / Institute Admin (verifications, branding, scholarships, proctoring, CMS)
│   │   │   └── super-admin/           # Platform operator control center (strictly isolated)
│   └── api/
│       └── v1/                        # Versioned REST API (shared with future mobile app)
│           ├── health/
│           ├── auth/                  # Session & role-aware portal resolver
│           ├── branding/              # Deployment JSON + organization_branding
│           ├── public-site/           # Public institute courses, faculty, toppers, testimonials, announcements
│           ├── crm/                   # Leads & stage transitions
│           ├── students/              # Student registration & admission
│           ├── consent/               # Guardian consent grant/revoke
│           ├── questions/             # Question bank + isolated answer keys
│           ├── tests/                 # Test builder & published tests
│           ├── attempts/              # Start/resume, autosave, idempotent server scoring
│           ├── proctoring/            # Events, private snapshot upload URLs, admin review
│           ├── scholarships/          # Versioned scholarship approvals
│           ├── batches/               # Batches & student allocations
│           ├── attendance/            # Daily attendance sessions & records
│           ├── dpps/                  # DPP generator & submissions
│           ├── remedial/              # Weak topics & remedial plans
│           ├── fees/                  # Invoices & receipts
│           ├── payments/              # Manual payment settings, submissions, proof URLs, admin verify
│           └── super-admin/           # Platform-only institute & plan management
├── components/
│   ├── ui/                            # shadcn/ui primitives
│   ├── layouts/                       # Portal shells (Sidebar/BottomNav responsive)
│   └── modules/                       # Domain UI components
├── lib/
│   ├── supabase/                      # browser.ts, server.ts, admin.ts, middleware.ts
│   ├── auth/                          # Session, RBAC, tenant context resolution
│   ├── validators/                    # Shared Zod schemas
│   ├── domain/                        # Pure business logic (scoring, levels, scholarships, weak topics)
│   ├── security/                      # Rate limiting, audit logger, webhook verification
│   └── utils/
├── i18n/                              # next-intl routing & message loaders (en, hi, mr)
└── types/                             # Database & domain TypeScript interfaces
```

### 5.2 State Management Strategy
- **Server Components**: Primary data loader for initial views.
- **TanStack Query**: Client-side caching, pagination, optimistic updates, background refetch for interactive tables and live dashboards.
- **Zustand (strictly scoped)**: Only used for high-frequency ephemeral client state such as active exam attempt UI state (current question index, local unsynced answer buffer, network connectivity badge, proctoring upload retry queue).
- **React Hook Form + Zod**: All forms share the exact Zod schemas used by API route handlers.

---

## 6. Multi-Tenant Database Design

*(Full DDL & table specifications live in [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md).)*

### 6.1 Core Tenant Isolation Pattern
Every tenant-scoped table includes `organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE` and composite foreign keys or trigger/policy checks ensuring parent-child relations belong to the same `organization_id`.

### 6.2 RLS Security Functions (PostgreSQL `SECURITY DEFINER` / `STABLE`)
- `public.is_super_admin()`: Checks `platform_admins` for `auth.uid()`.
- `public.is_org_member(org_id uuid)`: Verifies active membership in `organization_memberships` for `auth.uid()`.
- `public.has_org_role(org_id uuid, allowed_roles text[])`: Verifies membership + role match.
- `public.is_linked_parent(org_id uuid, target_student_id uuid)`: Verifies guardian link in `student_guardians`.

### 6.3 Answer Key Protection
`questions.correct_answer_json` and `questions.explanation` are **never** returned to student sessions. We separate question metadata/options (`question_options` without `is_correct` exposed, or server-projected DTOs / separate `question_answer_keys` table with staff-only RLS) so even a direct PostgREST query by a student JWT cannot read correct answers.

---

## 7. Online Testing and Proctoring

### 7.1 Exam Lifecycle State Machine
`not_started` → `in_progress` → `submitted` → `evaluated` (and optionally `flagged` / `invalidated` / `cleared` for integrity).

1. **Pre-Flight Check**: Verify test window (`starts_at <= now() <= ends_at`), verified guardian consent (if proctored or minor), and camera permission/test frame capture if proctoring is enabled.
2. **Start Attempt (`POST /api/v1/attempts/start`)**:
   - Idempotent: returns existing `in_progress` attempt if student refreshes/reconnects.
   - Records `started_at = now()` (server clock) and computes `server_deadline_at = min(started_at + duration_minutes, test.ends_at)`.
   - Generates a deterministic `shuffle_seed` stored on `test_attempts`, producing reproducible question and option ordering for that student.
3. **Autosave (`PUT /api/v1/attempts/[attemptId]/answers`)**:
   - Batches dirty answers with `client_sequence` and `updated_at`.
   - Rejects saves if `now() > server_deadline_at + grace_seconds (15s)` or `status != 'in_progress'`.
   - Stores offline answers in IndexedDB/localStorage and flushes automatically on reconnect.
4. **Idempotent Submission (`POST /api/v1/attempts/[attemptId]/submit`)**:
   - Uses atomic conditional update (`WHERE id = $1 AND status = 'in_progress'`) inside a transaction.
   - Repeated clicks or network retries return the already-submitted result without double scoring.
   - Server evaluates every question from `question_answer_keys` and writes `attempt_results` + topic breakdown.

### 7.2 Proctoring Architecture
- **Consent Gate**: Proctoring cannot start unless a valid `consent_records` row exists (`consent_type = 'camera_proctoring'`, `status = 'granted'`).
- **Snapshot Capture**: Client captures compressed WebP/JPEG (`<= 80 KB`, 480p) at org-configured intervals (e.g., 30s–90s) and requests a short-lived signed upload URL (`POST /api/v1/proctoring/upload-url`) targeting private bucket `proctoring-snapshots/{org_id}/{attempt_id}/{seq}.webp`.
- **Retry Queue**: Failed snapshot uploads queue locally (capped memory/IndexedDB) and retry with exponential backoff.
- **Event Telemetry**: Logs `tab_switch`, `window_blur`, `fullscreen_exit`, `camera_denied`, `offline_gap` to `proctoring_events` with severity score.
- **Human-in-the-Loop Policy**: Automated telemetry computes an advisory `integrity_risk_score` and raises `proctoring_status = 'pending_review'` when thresholds are crossed. **No automated penalty, zero-mark, or scholarship disqualification is ever applied without explicit admin review and logged reason.**

---

## 8. Scoring, Leveling, and Scholarship Engine

### 8.1 Server-Side Scoring
Pure TypeScript scoring engine (`src/lib/domain/scoring.ts`) invoked exclusively on the server:
- Supports `single_choice`, `multiple_choice` (partial or all-or-nothing), `numerical` (tolerance range), `integer`.
- Computes per-section, per-subject, per-topic, and overall raw score, accuracy, unattempted count, negative marks, and percentile within the test cohort.

### 8.2 Level Assignment Engine (`A+`, `A`, `B`, `C`, `D`)
Org-configurable rules (`level_policies` + `level_bands`) evaluate percentage or percentile:
- Default policy example: `A+` (>= 90%), `A` (>= 75%), `B` (>= 60%), `C` (>= 40%), `D` (< 40%).
- Stored on `student_level_assignments` with `policy_version` and `assigned_by` (`system` or `admin_override`).

### 8.3 Scholarship Engine
- **Versioned Policies**: `scholarship_policies` has immutable published versions (`version_number`). Each `scholarship_awards` record locks `policy_id` and `policy_version`.
- **Eligibility Gates**:
  1. `test_attempts.status = 'evaluated'`
  2. `test_attempts.proctoring_status IN ('not_required', 'cleared')` (flagged attempts are held until admin review clears them).
- **Approval Workflow**: System calculates `recommended_discount_percent` / `recommended_amount`; status begins as `pending_approval`. Admin approves, adjusts (mandatory `adjustment_reason`), or rejects—all written to `audit_logs`.

---

## 9. Weak-Student Support & Remedial Loop

1. **Detection**: After every test or DPP batch, `src/lib/domain/remedial.ts` aggregates rolling topic accuracy over the last $N$ attempts. Topics below org threshold (default `< 50%` accuracy with `>= 3` questions attempted) are flagged in `student_weak_topics`.
2. **Intervention**:
   - System recommends targeted DPPs and video/note resources per weak topic.
   - Teacher/Admin assigns a mentor (`mentor_id`) and creates a `remedial_plans` schedule with a target retest date.
3. **Closure**: Student completes remedial DPPs + retest; improvement delta is tracked and surfaced in both Teacher and Parent portals.

---

## 10. App and Web Integration (Web → Capacitor Android)

- **API-First Contract**: All mutations and mobile-consumable queries live under `/api/v1/*` returning deterministic JSON envelopes (`{ success, data, error, meta }`) validated by Zod, consumed through `src/lib/api/client.ts`.
- **Auth Portability**: Dual-mode authentication via `src/lib/auth/session.ts` supports cookie-based SSR sessions for Next.js web and `Authorization: Bearer <supabase_jwt>` for hosted/remote Capacitor Android clients using the same Supabase Auth project.
- **Native Capabilities Bridge & Safe Viewport**: `src/lib/native/capabilities.ts` provides a zero-dependency web/Capacitor adapter layer (`openExternalDocument`, `storageAdapter`, camera & notification capability probes), paired with `viewportFit: "cover"` and `interactiveWidget: "resizes-content"` for Android WebView ergonomics.

---

## 11. Responsive Design Strategy

Every page must pass automated and visual checks across:
- `360px` (compact Android mobile)
- `390px` (standard mobile)
- `768px` (tablet)
- `1024px` (laptop)
- `1366px` (desktop)

### Rules
- Zero horizontal page overflow (`overflow-x-hidden` only on outer safe wrappers; tables use contained horizontal scroll wrappers or mobile card views).
- Minimum `44px × 44px` touch targets on mobile interactive controls.
- Distinct portal navigation shells:
  - **Student / Parent**: Bottom tab bar on mobile (`< 768px`), compact top bar on desktop; distraction-free full-screen exam runner.
  - **Admin / Teacher / Super Admin**: Collapsible drawer on mobile, persistent compact sidebar on `>= 1024px`.
- Low-bandwidth optimization: System font fallbacks alongside variable fonts, compressed images, paginated lists (default 20 items), minimal client JS in public & student exam routes.

---

## 12. Security, Privacy, and Compliance

1. **Tenant Isolation**: Mandatory `organization_id` + RLS on all tenant tables + server-side membership validation.
2. **Auth & Session**: Phone OTP (`signInWithOtp` / `verifyOtp`) for students/parents; Email/password with strong password rules for staff; strict role separation.
3. **Minor Protection**: Guardian link (`student_guardians`), explicit consent records (`consent_records`) before camera proctoring or PII document storage, configurable data retention/purge window for proctoring photos.
4. **Private Storage**: `proctoring-snapshots`, `student-documents`, `fee-receipts` buckets are `public = false`. Access only via short-lived (60s–300s) server-minted signed URLs after verifying org + role/ownership.
5. **Input Validation & Rate Limiting**: Zod validation on every route; sliding-window rate limiter on OTP, login, public enquiry, answer autosave, and upload-url endpoints.
6. **Manual Payment Verification & Future Gateway Readiness**: All fee submissions enter via `PaymentProvider` (`ManualPaymentProvider` active) as `pending_verification`. Only org `owner`/`admin` can approve or reject with immutable audit logging; private payment proofs reside in `payment-proofs` behind short-lived signed URLs. Razorpay/Stripe/Cashfree gateway integration is intentionally deferred.
7. **Audit Logging**: Immutable `audit_logs` table capturing actor, org, action, entity type/id, before/after diff, IP, and timestamp for role changes, scholarship overrides, proctoring reviews, fee adjustments, and consent events.

---

## 13. Infrastructure, Deployment, and Costs

- **Compute**: Vercel (Next.js App Router, Edge Middleware, Node.js Route Handlers).
- **Database, Auth, Storage, Realtime**: Supabase (Managed PostgreSQL + PgBouncer + S3-backed Storage).
- **Cost Controls**:
  - Client-side snapshot compression (`<= 80 KB`) + automatic lifecycle purge (e.g., 30 days after admission cycle closes for unflagged attempts) keeps Storage costs minimal.
  - Indexed PostgreSQL queries with pagination; avoid heavy Realtime subscriptions outside active exam/notification channels.
- **Environments**: Local (`supabase start` / local `.env.local`), Preview (Vercel Preview + Staging Supabase), Production (Vercel Prod + Production Supabase with Point-in-Time Recovery).

---

## 14. Development Roadmap (Institute-First)

1. **Phase 0–1 (Completed Foundation)**: Architecture, multi-tenant SQL migrations (`0001`–`0005`), RBAC, pure scoring/leveling/scholarship/remedial engines, manual payment verification system, white-label branding resolver, Super Admin control center, and unit/responsive test suites.
2. **Phase 2 (Completed): Institute Website & Login Realignment**: Database migration `0006` (`public_courses`, `faculty_members`, `topper_achievements`, `testimonials`, `announcements`, `director`/`management` roles, tightened `organizations` insert RLS), root `/` institute homepage with all 11 institute sections, Student/Parent-prioritized login entry + secondary Management login, role-aware post-login redirects (`/api/v1/auth/me`), and `/management` portal.
2.5. **Phase 2.5 (Completed): Product Audit, UX Polish & Local Developer Control Center**: Complete product audit (`docs/PRODUCT_AUDIT.md`), portal visual tone differentiation, Sign Out + Home navigation + fixed `#hash` nav states, Management lead stage workflow, Admin Proctoring/Scholarship queue cards & student roster, Website Builder item publish/delete controls, gated `ALLOW_PUBLIC_ORG_ONBOARDING`, and strictly local-only (`NODE_ENV === "development"`) Developer Control Center at `/__local/diagnostics` backed by migration `0007` (`get_schema_diagnostics()`).
3. **Phase 3 (Next): Teacher & Student Academic Portals**: Interactive Teacher Portal (`/teacher` Question Bank, Test Builder, DPP Generator, Attendance, Remedial Mentor UI) and live Student Portal (`/student` test list, live `/student/exam/[attemptId]` hydration, scorecards, DPPs).
4. **Phase 4: Parent Consent, Proctoring & Scholarship Operations**: Interactive Parent Consent grant/revoke UI (`/parent`), Admin Proctoring Review & Scholarship Approval queues (`/admin`), and verified fee receipt generation (`fee-receipts` bucket).
5. **Phase 5: Live Supabase Verification & Production Hardening**: Live PostgreSQL RLS cross-tenant isolation integration tests, SMS/Email notification dispatchers, and deployment readiness.
6. **Phase 6 (Deferred): SaaS Marketing & Online Payment Gateways**: Separate SaaS sales website and optional gateway `PaymentProvider` adapters (Razorpay/Stripe/Cashfree).

---

## 15. API Conventions & Environment Variables

### 15.1 Standard API Envelope (`/api/v1/*`)
```json
{
  "success": true,
  "data": {},
  "error": null,
  "meta": { "requestId": "uuid", "timestamp": "ISO-8601" }
}
```
Error codes are structured (`UNAUTHORIZED`, `FORBIDDEN`, `TENANT_MISMATCH`, `VALIDATION_ERROR`, `RATE_LIMITED`, `CONSENT_REQUIRED`, `EXAM_EXPIRED`, `INTEGRITY_HOLD`, `CONFLICT`).

### 15.2 Required Environment Variables
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- `DATABASE_URL` (server/migrations/tests only)
- `INSTITUTE_CONFIG_PATH` (default `config/institute.config.json`)
- `PAYMENT_PROVIDER` (default `manual`; gateway adapters deferred)
- `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (optional distributed rate limit; in-memory fallback in dev)
- `ALLOW_PUBLIC_ORG_ONBOARDING` (optional `true` during initial bootstrap; defaults disabled so `/super-admin` provisions tenants)
- `CRON_SECRET` (server-only)

### 15.3 White-Label & Manual Payment References
- White-label deployment & organization override rules: [WHITE_LABEL_SETUP.md](./WHITE_LABEL_SETUP.md)
- Manual UPI/bank fee submission & verification lifecycle: [PAYMENT_WORKFLOW.md](./PAYMENT_WORKFLOW.md)
- Credential-free Supabase connection & Studio guide: [SUPABASE_SETUP.md](./SUPABASE_SETUP.md)
