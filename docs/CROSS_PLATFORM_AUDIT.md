# InstituteOS — Cross-Platform Architecture Audit & Capacitor Readiness Blueprint

> **Repository**: `https://github.com/er-rupesh7/instituteOS.git` (Primary InstituteOS Web + Future Capacitor Android App)  
> **Marketing Site Boundary**: `InstituteOS_Marketing` is a separate repository; connects exclusively via public institute discovery, onboarding, and auth entry URLs.  
> **Audit Date**: 2026-12-01

---

## 1. Detailed Architecture Audit (Observed Repository State)

### 1.1 Portals & Routing (`src/app/[locale]/`)
- **Public Institute Site**: `/[locale]` (`src/app/[locale]/page.tsx`) & `/[locale]/[orgSlug]` (`src/app/[locale]/(public)/[orgSlug]/page.tsx`) backed by `InstitutePublicSite.tsx` and `loadPublicInstitutePayload()` (`src/lib/website/loader.ts`).
- **Auth Entry Points**: `/[locale]/login/otp` (Student/Parent Phone OTP via Supabase `signInWithOtp` / `verifyOtp`), `/[locale]/login/staff` (Email + Password via `signInWithPassword`), `/[locale]/onboarding` (gated behind `ALLOW_PUBLIC_ORG_ONBOARDING=true`).
- **Authenticated Portals (`PortalShell.tsx`)**:
  - **Student Portal (`/student`)**: `variant="bottom-nav"`, `tone="student"`. Server-hydrates fee invoices, manual payments, and UPI/bank payment settings; renders live `ManualPaymentCenter`, plus summary cards for Admission/Mock Tests (`/student/exam/demo-preview`), DPPs, Scorecards & Leveling.
  - **Parent Portal (`/parent`)**: `variant="bottom-nav"`, `tone="parent"`. Server-hydrates linked children's invoices/payments via `student_guardians`; renders `ManualPaymentCenter`, plus summary cards for Guardian Consent and Attendance/Reports.
  - **Admin / Director Portal (`/admin` & `/admin/website`)**: `variant="sidebar"`, `tone="admin"`. Operational workspace for `owner`, `director`, `admin`, `counsellor` covering Payment Verification Queue, UPI/Bank Settings, White-Label Branding, Student Registration + Roster + Invoice Creation, Recent CRM Leads, `#proctoring` Review Queue, `#scholarships` Queue, and Website Builder.
  - **Management Portal (`/management`)**: `variant="sidebar"`, `tone="management"`. Role-scoped lead management (`ManagementLeadsClient.tsx` -> `PATCH /api/v1/crm/leads`) and Website Builder shortcut.
  - **Teacher Portal (`/teacher`)**: `variant="sidebar"`, `tone="teacher"`. Recognizes authenticated staff email; displays readiness cards for APIs (Question Bank, Tests, DPPs, Attendance, Remedial) — interactive faculty UI is scheduled next.
  - **Super Admin Portal (`/super-admin`)**: `variant="sidebar"`, `tone="super-admin"`. Isolated via `platform_admins`; creates/suspends institutes, inspects platform overview and audit logs.
  - **Exam Runner (`/student/exam/[attemptId]`)**: Fullscreen responsive runner (`ExamRunnerClient.tsx`) hydrating static preview for `demo-preview`; real UUID attempts return `notFound()` until Student Test Launch UI hydrates DB tests.
  - **Dev Control Center (`/__local/diagnostics`)**: Strictly `NODE_ENV === "development"` (HTTP `404` in production across middleware, page, and API route).

### 1.2 Authentication, Authorization & Multi-Tenant Identification
- **Single Auth Authority**: Supabase Auth (`@supabase/ssr` + `@supabase/supabase-js`) handles Phone OTP (Student/Parent) and Email/Password (Director/Admin/Management/Teacher/Counsellor/Super Admin).
- **Institute / Tenant Resolution**:
  - Public routes resolve institute by `slug` (`/en/[orgSlug]`) or `DEFAULT_INSTITUTE_SLUG` fallback on `/`.
  - Authenticated API routes resolve membership strictly server-side (`resolveTenantContext()` in `src/lib/auth/tenant.ts`), matching optional `x-organization-id` header or `coachhub_org_id` cookie against active rows in `organization_memberships` and enforcing RBAC permissions via `hasPermission()` (`src/lib/auth/rbac.ts`).
  - `GET /api/v1/auth/me` returns authoritative role, `organizationId`, `organizationSlug`, `memberships[]`, and portal redirect path (`owner`/`director`/`admin` → `/admin`, `management` → `/management`, `teacher` → `/teacher`, `counsellor` → `/management`, `student` → `/student`, `parent` → `/parent`, `super_admin` → `/super-admin`).
  - **Pre-Fix Cross-Platform Auth Gap Resolved**: Previously `resolveTenantContext`, `resolveSuperAdminContext`, and `/api/v1/auth/me` only inspected SSR cookies. Updated in Phase 3B (`src/lib/auth/session.ts`) to support both SSR cookies AND `Authorization: Bearer <supabase_jwt>`.

### 1.3 API Surface vs. Server Actions & Database Queries
- **Server Actions**: **Zero `"use server"` actions** — every client mutation goes cleanly through versioned REST JSON endpoints under `/api/v1/*` (`{ success, data, error, meta }`), which is ideal for cross-platform Web + Capacitor Android compatibility.
- **Database Queries & RLS Usage**:
  - Portal Server Components and `/api/v1/*` handlers enforce membership/role checks cleanly on the server and execute scoped queries using `createSupabaseAdminClient()` filtered by verified `ctx.organizationId`.
  - PostgreSQL RLS policies are authored across all 53 tables in `supabase/ONE_CLICK_SETUP.sql` (and `0001`–`0007`), keeping `question_answer_keys`, `proctoring_*`, and private storage buckets protected even if direct Supabase client queries are issued later.

### 1.4 Camera, File Upload, Location, Notifications & Browser-Only Dependencies
- **Direct Browser API Usages Found**:
  1. `AdminOperationsClient.tsx`: Used `window.open(signedUrl, "_blank", "noopener,noreferrer")` for manual payment proof viewing (risk: Android WebView popup blocking). **Mitigated** via `openExternalDocument()` in `src/lib/native/capabilities.ts`.
  2. `ExamRunnerClient.tsx`: Used direct `window.localStorage` calls and `document.visibilitychange` telemetry. Direct `localStorage` throws `QuotaExceededError` / `SecurityError` in restricted WebViews. **Mitigated** via `storageAdapter` in `src/lib/native/capabilities.ts`; note `visibilitychange` misses native Android backgrounding/split-screen switches until Capacitor `@capacitor/app` (`appStateChange`) is added during Android packaging.
  3. `WebsiteBuilderClient.tsx`: Uses HTML5 desktop drag events (`onDragStart`/`onDragOver`) for section ordering; already paired with touch-friendly `ArrowUp` / `ArrowDown` controls.
  4. `ManualPaymentCenter.tsx` & `WebsiteBuilderClient.tsx`: Use `<input type="file">` -> signed Supabase Storage upload URLs (`PUT`). Works in Android WebView `WebChromeClient` once file chooser Intent is wired, with `@capacitor/camera` / `@capacitor/filesystem` recommended for receipt capture UX later.
  5. `login/otp/page.tsx`: Reads `window.location.search` lazily on mount. Safe in `"use client"` components, though `useSearchParams` or clean prop hydration is preferred long-term.
- **Location**: No runtime geolocation dependency currently exists; `getGeolocationCapabilities()` pattern fits cleanly into `src/lib/native/capabilities.ts` if attendance check-ins later add geofencing.
- **Notifications**: Backend inserts `in_app` rows into `public.notifications`; no Web Push / FCM mobile dispatcher is wired yet.

---

## 2. Feature-by-Feature Implementation Status Report

| Module / Feature | Status | Evidence & Notes |
|---|---|---|
| **Public Institute Homepage (`/`, `/[orgSlug]`, `/api/v1/public-site`)** | **Complete & Working** | Server-rendered sections, branding, courses, faculty, toppers, testimonials, announcements, public enquiry form; safe `config/institute.config.json` fallback when unconfigured. |
| **Dynamic Website Builder (`/admin/website`, `/api/v1/website/*`)** | **Complete & Working** | 10 section types, drag + arrow reorder, hide/show, image signed upload, CMS item create/publish/delete, versioned publish (`website_page_versions`). |
| **White-Label Branding System (`/api/v1/branding`)** | **Complete & Working** | `SYSTEM < JSON < DB` precedence validated in `branding.test.ts`; Admin form updates `organization_branding`. |
| **Manual Payment System (`/api/v1/payments/*`, `ManualPaymentCenter`, `AdminOperationsClient`)** | **Complete & Working** | Student/Parent submit UTR + optional private `payment-proofs` signed upload -> `pending_verification`; Director/Owner/Admin approve/reject with audit log & balance update. |
| **Admission Enquiry CRM (`/management`, `/api/v1/crm/leads`)** | **Complete & Working** | Public enquiry submit (`ENQ-...` code + staff notification) + Management stage progression UI (`PATCH`). |
| **Super Admin Control Center (`/super-admin`, `/api/v1/super-admin/*`)** | **Complete & Working** | Isolated `platform_admins` check; creates/suspends institutes, lists overview & audit logs. |
| **Auth Login Flows & Role Routing (`/login/otp`, `/login/staff`, `/api/v1/auth/me`)** | **Complete & Working** | Cookie + Bearer JWT resolution, active institute lookup, role-based portal redirects (live SMS/Email auth requires connected Supabase auth providers). |
| **Student Admission & Fee Invoice Creation (`AdminOperationsClient`, `/api/v1/students`, `/api/v1/fees/invoices`)** | **Complete & Working** | Admin tab registers students, lists admitted roster, creates fee invoices synced to Student/Parent portals. |
| **Local Developer Diagnostics (`/__local/diagnostics`)** | **Complete & Working** | Strictly `NODE_ENV === "development"` (HTTP 404 in prod); inspects DB health, OpenAPI, buckets, RPC metadata & `ONE_CLICK_SETUP.sql` manifest. |
| **Online Exam Runner (`/student/exam/[attemptId]`, `/api/v1/attempts/*`)** | **Partially Implemented** | Backend APIs (`start`, `answers`, `submit`, deterministic server scoring/leveling) work & pass tests; UI works for `demo-preview`, while real live DB `attemptId` hydration & camera snapshot loop UI are pending Phase 3. |
| **Admin Proctoring & Scholarship Review (`/admin#proctoring`, `#scholarships`, `/api/v1/proctoring/*/review`, `/api/v1/scholarships/*/decision`)** | **Partially Implemented** | Read queues render pending rows in `/admin`; approve/reject/clear review buttons calling existing POST endpoints remain to be wired. |
| **Guardian Consent Management (`/parent#consent`, `/api/v1/consent`)** | **Backend Exists / UI Summary Only** | `GET/POST /api/v1/consent` enforces guardian-student linkage + audit logs; `/parent` currently displays an informational card rather than interactive grant/revoke toggles. |
| **Teacher Portal (`/teacher`, `/api/v1/questions`, `/tests`, `/dpps`, `/attendance`)** | **Backend Exists / Placeholder UI** | All 5 backend routes (`questions`, `tests`, `dpps`, `attendance`, `batches`) exist and enforce RBAC; `/teacher` intentionally shows readiness cards until Phase 3. |
| **Batches & Student Academics (`/api/v1/batches`, `/student`)** | **Backend Exists / Summary Cards Only** | `GET/POST /api/v1/batches` exists; `/student` & `/parent` attendance/DPP/remedial panels are summary cards pending Phase 3/4. |
| **Fee Receipt PDF Generator (`fee-receipts` bucket)** | **Not Implemented** | Schema & bucket exist; PDF generation & download UI deferred to Phase 4. |
| **Push Notifications / SMS / WhatsApp Dispatch** | **Not Implemented** | DB inserts `in_app` rows only; external push/FCM/WhatsApp/SMS workers not implemented yet. |
| **Capacitor Android Packaging (`android/`)** | **Not Implemented (Deferred by Design)** | Preparation abstractions added (`session.ts`, `api/client.ts`, `native/capabilities.ts`); Capacitor installation intentionally held until Director/Teacher/Student portals stabilize. |

---

## 3. Cross-Platform Compatibility Issues Found & Minimal Resolutions

| Issue | Web / Android Risk | Resolution / Current Status |
|---|---|---|
| Cookie-only server auth in `tenant.ts` / `super-admin.ts` / `/api/v1/auth/me` | Cross-origin or Bearer-authenticated Android API calls failed `401` | Added `src/lib/auth/session.ts` supporting `Authorization: Bearer <jwt>` + cookie SSR fallback cleanly. |
| Direct `fetch("/api/...")` scattered across clients | Relative `/api/...` fails if Capacitor ever bundles static HTML without hosted server origin | Added `src/lib/api/client.ts` (`resolveApiUrl`, `apiRequest`) with `NEXT_PUBLIC_API_BASE_URL` + Bearer attachment. |
| `window.open()` for private signed storage proofs | Blocked popups or poor UX inside Android WebView | Added `openExternalDocument()` in `src/lib/native/capabilities.ts` using Capacitor Browser bridge when present + fallback. |
| Direct `window.localStorage` in Exam Runner | Throws in restricted WebViews or private modes | Added `storageAdapter` try/catch wrapper in `src/lib/native/capabilities.ts`. |
| Missing `viewportFit`, Android keyboard resize, and gesture safe-area | Fixed bottom tabs overlapped by Android gesture bar; soft keyboard covers inputs | Added `Viewport` export (`viewportFit: "cover"`, `interactiveWidget: "resizes-content"`), `touch-action: manipulation`, and `pb-[env(safe-area-inset-bottom)]` on mobile nav. |
| HTML5 Drag-and-Drop in Website Builder | `onDragStart` does not trigger reliably on Android touchscreens | Touch-accessible Up/Down arrow controls already exist alongside drag handles. |
| Proctoring camera stream & tab-switch listener | Web `visibilitychange` ignores native app-switcher minimize until native lifecycle hook | Documented `@capacitor/camera` + `@capacitor/app` swap path via `src/lib/native/capabilities.ts`. |

---

## 4. Recommended API & UI Architecture

- **Single Shared API Surface (`/api/v1/*`)**: Web (`https://<domain>`) and future Android WebView call the **exact same endpoints**, validated by the exact same Zod schemas (`src/lib/validators`), RBAC (`src/lib/auth/rbac.ts`), and `resolveTenantContext()`.
- **Dual-Mode Auth Contract**:
  - Same-origin Browser / Hosted Capacitor WebView uses Supabase cookies (`@supabase/ssr`) or Bearer header transparently via `apiRequest()`.
  - Multi-institute selection propagates via `x-organization-id` header (and `/[orgSlug]` routing) and is strictly verified against `organization_memberships`.
- **UI & Native Bridge Pattern**:
  - Business logic lives in `src/lib/domain/*` and API routes; UI components remain responsive (`360px`–`1366px`, `>= 44px` touch targets, zero hover-only controls); native device features (camera capture, file downloads, FCM push tokens, app lifecycle) plug into `src/lib/native/capabilities.ts`.

---

## 5. Capacitor Readiness Evaluation & Proposed Android Folder Structure

### 5.1 Can Next.js 15 Be Packaged as a Static Bundle (`output: "export"`) Today?
**No — not without losing core App Router functionality.**
- **SSR Routes**: `/[locale]`, `/[locale]/[orgSlug]`, `/admin`, `/admin/website`, `/management`, `/student`, `/parent`, `/teacher`, `/super-admin`, and `/student/exam/[attemptId]` are dynamic Next.js Server Components using `cookies()`, `headers()`, request-time DB queries, and server branding resolution.
- **API Routes That Must Stay Hosted**: All 26 `/api/v1/*` routes (`attempts/*`, `payments/*`, `proctoring/*`, `website/*`, `super-admin/*`, `auth/me`, etc.) require Node/Edge runtime, `SUPABASE_SERVICE_ROLE_KEY`, Zod validation, private signed URLs, and server clocks (`server_deadline_at`).
- **Edge Middleware (`src/middleware.ts`)**: Handles `next-intl` locale negotiation, cookie session refresh, and `/__local` production 404 lockout.

### 5.2 Recommended Production Strategy for Capacitor Android
1. **Recommended Strategy (Hosted HTTPS App Shell + Capacitor Native Bridge)**:
   - Deploy InstituteOS Next.js 15 cleanly over HTTPS (e.g. `https://app.yourinstitute.in` or wildcard tenant domains).
   - Configure Capacitor Android (`capacitor.config.ts`) to load the hosted HTTPS production URL (never a local dev reload URL!) + bundle a lightweight offline fallback screen (`mobile-shell/index.html`) inside the APK for network outages.
   - Inject Capacitor plugins (`@capacitor/app`, `@capacitor/camera`, `@capacitor/browser`, `@capacitor/push-notifications`, `@capacitor/network`) into the Android WebView; `src/lib/native/capabilities.ts` detects `window.Capacitor` automatically and activates native features while leaving web browsers untouched.
2. **Future Option B (Decoupled Offline-First Static Client)**:
   - Only needed if a future milestone requires offline-first full portal chrome inside the APK; `/api/v1/*` is already Bearer-JWT ready via `resolveAuthenticatedUser()` + `src/lib/api/client.ts` (`NEXT_PUBLIC_API_BASE_URL`).

### 5.3 Proposed Capacitor Folder Structure Inside Original `instituteOS` Repo

```text
instituteOS/
├── src/
│   ├── lib/
│   │   ├── api/client.ts               # Already prepared (NEXT_PUBLIC_API_BASE_URL + Bearer + org header)
│   │   ├── auth/session.ts             # Already prepared (Cookie + Bearer JWT verification)
│   │   └── native/capabilities.ts      # Already prepared (Web fallback + Capacitor bridge hooks)
├── mobile-shell/                       # Minimal static offline / loading shell bundled in APK
│   └── index.html                      # Branded offline recovery + retry screen
├── capacitor.config.ts                 # Future root Capacitor config (appId, appName, server.url HTTPS)
└── android/                            # Generated later via `npx cap add android` (Gradle, AndroidManifest.xml)
```

---

## 6. Exact Future Android Integration Plan (Zero Speculation)

1. **Stabilize Web Portals First**: Apply `supabase/ONE_CLICK_SETUP.sql`, complete Director Control Center, Teacher Portal, Student Exam hydration, and Parent Consent UIs.
2. **Configure Production HTTPS Domain & Deep Links**: Host InstituteOS over HTTPS; publish `/.well-known/assetlinks.json` under `public/.well-known/` for Android App Links (`/en/[orgSlug]`, OTP deep links).
3. **Initialize Capacitor (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`)**:
   - Add `capacitor.config.ts` pointing `server.url` to `https://<production-domain>` with `server.errorPath = "offline.html"` backed by `mobile-shell/`.
   - Keep `npm run dev` / `next build` completely independent so CI web builds remain fast.
4. **Integrate Native Plugins via `src/lib/native/capabilities.ts`**:
   - `@capacitor/browser` -> opens private signed fee proof & receipt URLs cleanly.
   - `@capacitor/camera` -> optional native camera capture for KYC docs & proctoring.
   - `@capacitor/app` -> Android hardware Back button routing & `appStateChange` exam proctoring telemetry.
   - `@capacitor/push-notifications` -> Firebase Cloud Messaging (FCM) device token registration synced to a verified `/api/v1/notifications/devices` endpoint later.
5. **Android Studio Verification & Play Store Release**: Configure `CAMERA` / `POST_NOTIFICATIONS` permissions in `AndroidManifest.xml`, validate soft keyboard & safe-area layouts on physical Android devices, generate signed AAB bundle.
