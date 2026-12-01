# CoachHub / InstituteOS — Live Supabase Readiness, Schema Verification & Multi-Tenant Security Audit (Phase 3A)

> **Audit Date**: 2026-12-01  
> **Scope**: Environment Verification, Migration Readiness (`0001`–`0007`), Live PostgreSQL / PostgREST / Auth / Storage Probing, Multi-Tenant RLS Audit, and Safe Execution Plan.  
> **Security Guarantee**: Zero API keys, service-role tokens, database passwords, raw connection strings, or student/parent PII are exposed in this audit.

---

## 1. Configured Supabase Environment Verification

| Check | Observed Evidence | Status |
|---|---|---|
| **Configuration Source** | `.env.local` exists locally; `supabase/config.toml` and `supabase/.temp` do **not** exist; `supabase` CLI (`not found`) and `psql` (`not found`) are not installed locally. | Local `.env.local` only (no linked CLI project) |
| **`NEXT_PUBLIC_SUPABASE_URL`** | Present, valid `https://` protocol targeting `viau***.supabase.co` | Valid HTTPS project URL |
| **`NEXT_PUBLIC_SUPABASE_ANON_KEY`** | Present, non-placeholder (`length: 208`) | Validated present |
| **`SUPABASE_SERVICE_ROLE_KEY`** | Present, non-placeholder (`length: 219`), kept strictly server-side | Validated present |
| **`DATABASE_URL`** | Present (`postgresql://`), host `db.viau***.supabase.co:5432/postgres` | Project ref matches URL |
| **Project Identity Match** | Host project reference extracted from `NEXT_PUBLIC_SUPABASE_URL` and `DATABASE_URL` match identically (`viauld***` prefix). | Matched |
| **Direct PostgreSQL TCP (`5432`)** | `dns.lookup` returned **IPv6 only (`family: 6`)**; TCP socket connect timed out (`TCP_POSTGRES_ERR: timeout`). | Direct DB port unreachable over local network |
| **App-Level Flags** | `PAYMENT_PROVIDER=manual`, `DEFAULT_INSTITUTE_SLUG=demo-academy`, `ALLOW_PUBLIC_ORG_ONBOARDING=unset` (self-onboarding gated with `403`). | Verified |

---

## 2. Live Runtime Connectivity & Schema Verification (Read-Only Probes)

All probes below were executed read-only via `@supabase/supabase-js` and authenticated `fetch` against `NEXT_PUBLIC_SUPABASE_URL`:

| Probe Target | Observed Output | Interpretation |
|---|---|---|
| **Supabase Auth** (`GET /auth/v1/health`) | `HTTP 200` (`GoTrue v2.199.0`) | **Connected & Healthy** |
| **PostgREST OpenAPI Spec** (`GET /rest/v1/` with `service_role`) | `HTTP 200` — `PUBLIC_DEFINITIONS_COUNT: 0`, `PUBLIC_DEFINITIONS: []`, `RPC_PATHS: []` | **API Reachable, Zero Tables/Functions Exposed in `public`** |
| **Organizations Select** (`GET /rest/v1/organizations?select=id&limit=1`) | `HTTP 404` (`PGRST205`: `Could not find the table 'public.organizations' in the schema cache`) | **`organizations` Table Does Not Exist Remotely** (Note: `HEAD` count returned `204/null` masking missing table until fixed in `collector.ts`!) |
| **Diagnostic RPC** (`POST /rest/v1/rpc/get_schema_diagnostics`) | `HTTP 404` (`PGRST202`: `Could not find the function public.get_schema_diagnostics without parameters in the schema cache`) | **Migration `0007` Pending** |
| **Storage Buckets** (`admin.storage.listBuckets()`) | `HTTP 200` — `[]` (`0` buckets) | **Storage Connected, Zero Buckets Created Remotely** |
| **Realtime Health** (`GET /realtime/v1/api/tenants/realtime-dev/health`) | `HTTP 401` | Endpoint reachable; tenant token/channel check gated (`permission_denied` / auth-gated) |

### Live Schema vs. Designed Schema Diff

- **Actual `public` Tables**: `0` (Designed: **38 tables** across migrations `0001`–`0006`).
- **Actual `public` Functions**: `0` (Designed: `set_updated_at`, `is_super_admin`, `is_org_member`, `has_org_role`, `is_linked_parent`, `is_student_self`, `storage_path_org_id`, `get_schema_diagnostics`).
- **Actual Storage Buckets**: `0` (Designed: **5 buckets** — 4 private + 1 public).
- **Conclusion**: The connected Supabase project is currently a **clean/unmigrated remote instance** with **all 7 SQL migrations pending**.

---

## 3. Migration Readiness Audit (`0001` through `0007`)

> None of the migrations below have been applied to the remote Supabase project (`PUBLIC_DEFINITIONS_COUNT: 0`, `STORAGE_BUCKETS: []`, `PGRST202` on `get_schema_diagnostics`).

| # | Migration Filename | Purpose & Dependencies | Tables / Columns Created | RLS Policies Created | Functions / Storage Created | Safe Execution Order & Remote Status |
|---|---|---|---|---|---|---|
| **1** | `202612010001_core_tenancy_rbac.sql` | Core platform admins, SaaS billing plans/subscriptions, organizations, branches, academic sessions, profiles, memberships, RBAC helpers & base buckets. **Deps**: `pgcrypto`, `auth.users`. | `platform_admins`, `saas_plans`, `organizations`, `saas_subscriptions`, `branches`, `academic_sessions`, `profiles`, `organization_memberships` (+ triggers & default SaaS plan seeds) | 15 policies covering all 8 tables | `set_updated_at()`, `is_super_admin()`, `is_org_member()`, `has_org_role()`; Storage buckets: `proctoring-snapshots`, `student-documents`, `fee-receipts` (all `public = false`) | **Order 1** — **PENDING** |
| **2** | `202612010002_crm_consent_students.sql` | Website base pages, CRM leads & activities, admitted students, guardians, minor-guardian links, and consent ledger. **Deps**: `0001`. | `website_pages`, `students`, `leads`, `lead_activities`, `guardians`, `student_guardians`, `consent_records` | 15 policies across all 7 tables | `is_linked_parent()`, `is_student_self()` | **Order 2** — **PENDING** |
| **3** | `202612010003_assessment_proctoring.sql` | Subjects, topics, questions, **staff-isolated answer keys**, tests, sections, test questions, attempts, answers, results, and proctoring logs/snapshots. **Deps**: `0001`, `0002`. | `subjects`, `topics`, `questions`, `question_answer_keys`, `tests`, `test_sections`, `test_questions`, `test_attempts`, `attempt_answers`, `attempt_results`, `proctoring_events`, `proctoring_snapshots` | 18 policies across all 12 tables (strict staff-only on `question_answer_keys`) | Triggers (`trg_questions_updated_at`, `trg_question_answer_keys_updated_at`, `trg_tests_updated_at`) | **Order 3** — **PENDING** |
| **4** | `202612010004_leveling_scholarships_academics_fees.sql` | Level policies/assignments (`A+`..`D`), scholarship policies/awards, weak topics, remedial plans, batches, enrollments, attendance, DPPs, fees/payments, notifications, immutable audit log. **Deps**: `0001`–`0003`. | `level_policies`, `student_level_assignments`, `scholarship_policies`, `scholarship_awards`, `student_weak_topics`, `remedial_plans`, `batches`, `batch_enrollments`, `attendance_sessions`, `attendance_records`, `dpps`, `dpp_submissions`, `fee_plans`, `fee_invoices`, `fee_payments`, `notifications`, `audit_logs` | 29 policies across all 17 tables (`audit_logs` SELECT-only) | Triggers (`trg_scholarship_awards_updated_at`, `trg_remedial_plans_updated_at`) | **Order 4** — **PENDING** |
| **5** | `202612010005_manual_payments_branding_superadmin.sql` | White-label branding, institute UPI/bank settings, manual payment verification hardening (`utr_reference`, duplicate-UTR partial index), `platform_settings`, storage RLS. **Deps**: `0001`–`0004`. | `organization_branding`, `institute_payment_settings`, `platform_settings`; `ALTER TABLE fee_invoices`, `fee_payments` | 14 policies (`organization_branding`, `institute_payment_settings`, `fee_payments`, `platform_settings`, + 7 `storage.objects` policies) | `storage_path_org_id()`; Buckets: `payment-proofs` (`false`), `branding-assets` (`true`) | **Order 5** — **PENDING** |
| **6** | `202612010006_institute_public_cms_and_hardening.sql` | Role expansion (`director`, `management`), tightens `organizations_insert` to `is_super_admin()`, `result_publication` consent, versioned page builder, public CMS tables, lead fields. **Deps**: `0001`, `0002`, `0005`. | `website_page_versions`, `public_courses`, `faculty_members`, `topper_achievements` (`CHECK` consent before publish), `testimonials` (`CHECK` consent), `announcements`; alters `organization_memberships`, `consent_records`, `organization_branding`, `leads` | 14 policies (updated `organizations_insert`, `org_branding_admin_write`, + 12 CMS policies) | Triggers on `public_courses`, `faculty_members`, `topper_achievements` | **Order 6** — **PENDING** |
| **7** | `202612010007_local_diagnostics_rpc.sql` | Least-privileged read-only catalog/RLS/migration/aggregate counts RPC for `/__local/diagnostics`. **Deps**: `0001`–`0006` (must execute last because `v_counts` references all core tables). | None | None | `get_schema_diagnostics()` (`SECURITY DEFINER`, revoked from `PUBLIC`/`anon`/`authenticated`, granted solely to `service_role`) | **Order 7** — **PENDING** |

---

## 4. Tenant Isolation, RBAC & RLS Security Audit (SQL Definition Review)

Every single one of the **44 tables** across migrations `0001`–`0006` enables Row Level Security (`ENABLE ROW LEVEL SECURITY`). Every tenant-owned table includes `organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE` and an `organization_id`-leading index.

### 4.1 Role & Access Verification Matrix (By Design in Migrations + App Code)

| Domain / Data Class | Student | Linked Parent | Teacher | Management / Counsellor | Director / Owner / Admin | Super Admin |
|---|---|---|---|---|---|---|
| **Public CMS (`website_page_versions`, `public_courses`, `faculty_members`, `topper_achievements`, `testimonials`, `announcements`)** | Read published active org only | Read published active org only | Read published active org only | Full CRUD in own org (`0006` updated) | Full CRUD in own org | Full visibility |
| **`question_answer_keys`** | **Zero access** | **Zero access** | Full access in own org | **Zero access** | Owner/Admin full access | Super Admin RLS bypass via `has_org_role` |
| **`test_attempts` / `attempt_results`** | Read own (`is_student_self`); writes strictly server API | Read linked child (`is_linked_parent`) | Read org attempts | Counsellor read only | Owner/Admin read & review | Super Admin RLS bypass |
| **`proctoring_events` / `proctoring_snapshots`** | **Zero SELECT / DELETE** (snapshots write-only upload via API) | **Zero direct snapshot access** | **Zero access** | **Zero access** | Owner/Admin review & read only | Super Admin RLS bypass |
| **`fee_payments`** | Read own; insert `pending_verification` + `manual` + `verified_by IS NULL` only | Read linked child; insert `pending_verification` + `manual` only | **Zero access** | Counsellor insert manual claim only | Owner/Admin verify (`received`/`rejected`) | Super Admin RLS bypass |
| **`audit_logs`** | **Zero access** | **Zero access** | **Zero access** | **Zero access** | Owner/Admin SELECT only (immutable) | SELECT only |
| **`platform_admins` / `platform_settings`** | **Zero access** | **Zero access** | **Zero access** | **Zero access** | **Zero access** | Isolated Super Admin access |

### 4.2 Concrete SQL & RLS Findings to Address Before Live Multi-User Direct Queries (Important)

1. **`director` & `management` Role Lag in `0001`–`0005` RLS Policies**:
   - Migration `0006` added `'director'` and `'management'` to `organization_memberships.role`, and updated CMS + `organization_branding` RLS policies.
   - **Finding**: Earlier RLS policies in `0001`–`0005` (`organizations_update`, `leads_staff_all`, `lead_activities_staff_all`, `students_*`, `guardians_*`, `student_guardians_*`, `consent_records_*`, `fee_invoices_*`, `fee_payments_*`, `fee_plans_*`, `scholarship_*`, `batches_*`, `institute_payment_settings_admin_write`, `audit_logs_select_admin`, and `storage.objects` policies) still check `ARRAY['owner', 'admin']` (or `'counsellor'`) without `'director'` / `'management'`.
   - **Impact**: Server API routes (`/api/v1/*`) currently work for `director` & `management` because they enforce TypeScript RBAC in `resolveTenantContext()` and execute via `createSupabaseAdminClient()`. However, **any future direct browser/Supabase JWT query by a `director` or `management` user would be denied by RLS** until a follow-up hardening migration updates those policies.
2. **`is_super_admin()` Cross-Tenant RLS Shortcut**:
   - In `0001:154-183`, `is_org_member(p_org_id)` and `has_org_role(p_org_id, p_roles)` start with `SELECT public.is_super_admin() OR EXISTS (...)`.
   - **Impact**: App API routes keep Super Admins strictly isolated from institute student workflows unless explicitly authorized, while inside PostgreSQL any JWT belonging to `platform_admins` bypasses tenant RLS checks via `is_super_admin()`. Keep staff/super-admin accounts strictly separate or scope `is_org_member`/`has_org_role` cleanly in a future hardening migration if Super Admin read-only boundaries should be enforced in SQL too.
3. **`storage.objects` Missing/Partial Policies**:
   - `student-documents` (`0005:247`) has a `SELECT` policy but **no `INSERT` policy** for client uploads.
   - `branding-assets` (`0005:261`) grants write access to `['owner', 'admin']`, excluding `'director'` and `'management'`.
   - `fee-receipts` (`0001:275`) intentionally has no client `storage.objects` policies (default-deny; accessible only via server-minted signed URLs).
   - `storage_path_org_id(object_name)` (`0005:202`) omits `SET search_path = public`.

---

## 5. Storage Audit (Expected vs. Live)

| Bucket Name | Expected Visibility | Exists Remotely? | Designed `storage.objects` Policies | Audit Finding |
|---|---|---|---|---|
| `proctoring-snapshots` | **Private** (`false`) | **No (`missing`)** | Org member `INSERT`; `owner`/`admin` `SELECT` | Defined in `0001` & `0005` — pending push |
| `student-documents` | **Private** (`false`) | **No (`missing`)** | `owner`/`admin`/`counsellor` or uploader `SELECT` | Missing `INSERT` policy in `0005` + pending push |
| `fee-receipts` | **Private** (`false`) | **No (`missing`)** | Default deny (server-signed only) | Defined in `0001` — pending push |
| `payment-proofs` | **Private** (`false`) | **No (`missing`)** | Org member `INSERT`; `owner`/`admin` or uploader `SELECT` | Defined in `0005` — pending push |
| `branding-assets` | **Public** (`true`) | **No (`missing`)** | Public `SELECT`; `owner`/`admin` `FOR ALL` | Should add `'director'`/`'management'` in hardening migration + pending push |

---

## 6. Why Migrations Were Not Applied Automatically & Safe Execution Instructions

### Blocking Conditions Observed
1. **No local CLI/DB client**: Neither `supabase` CLI nor `psql` is installed on this host, and no `supabase/config.toml` / linked `.temp` ref exists.
2. **IPv6-only direct Postgres unreachable**: `db.viau***.supabase.co:5432` resolves solely to IPv6 (`family: 6`), and TCP connections to port `5432` time out from this local environment.
3. **No DDL API via service role**: PostgREST HTTP REST intentionally cannot run DDL migrations (`CREATE TABLE`, `CREATE POLICY`, etc.), and no force-reset or destructive action should ever be attempted.

### Exact Safe Application Steps (Choose Option A or Option B)

#### Option A: Consolidated One-Click SQL Script (Recommended for Fresh Supabase Projects)
Use the single consolidated script **`supabase/ONE_CLICK_SETUP.sql`**, which merges `0001`–`0007` plus `0008` RLS/storage/RBAC hardening into a single transaction (`BEGIN; ... COMMIT;`) without `psql` meta-commands:
1. Open **Supabase Dashboard → SQL Editor → New query**.
2. Paste the entire contents of `supabase/ONE_CLICK_SETUP.sql`.
3. Click **RUN** once.
4. Inspect the trailing verification result row returned at the bottom of SQL Editor (`matched_tables_created = 53`, `matched_tables_with_rls = 53`, `missing_tables = []`, `required_functions_present = 8`, `valid_storage_buckets_present = 5`, `pgcrypto_extension_present = 1`, `diagnostics_rpc_verified = true`).
5. *(Optional)* Only if you want sample `"Apex Science Academy"` (`demo-academy`) demo data, run `supabase/seed.sql` separately afterwards.
6. Refresh `http://localhost:3000/__local/diagnostics` in dev mode and confirm `overallStatus = connected`, setup mode `Consolidated ONE_CLICK_SETUP.sql (not CLI-tracked)` (`platform_settings.database_setup_manifest`), `bucketCount = 5`, and `rlsCoveragePercent = 100%`.

#### Option B: Individual Ordered Migrations in SQL Editor (Alternative)
If applying files individually instead of `supabase/ONE_CLICK_SETUP.sql`, execute `202612010001` through `202612010007` in ascending order, keeping in mind the `0008` hardening recommendations resolved in `ONE_CLICK_SETUP.sql`.

#### Option C: Supabase CLI + Pooler (CLI Push)
1. Install Supabase CLI (`brew install supabase/tap/supabase`).
2. Link your project over HTTPS:
   ```bash
   supabase link --project-ref <your-project-ref>
   ```
   *(If direct port 5432 times out over IPv6 on your network, pass the IPv4 Session Pooler URL from Supabase Studio → Project Settings → Database.)*
3. Preview without modifying remote state first:
   ```bash
   supabase db push --dry-run
   ```
4. Apply safely:
   ```bash
   supabase db push
   ```
5. Verify immediately in dev mode at `http://localhost:3000/__local/diagnostics` (confirm `Connected`, schema count, table count, `5/5` storage buckets, and `100%` RLS coverage).

---

## 7. Checklist Before Building the Director Control Center
1. Run `supabase/ONE_CLICK_SETUP.sql` in **Supabase Studio → SQL Editor** (or apply `0001`–`0007` via CLI).
2. Refresh `/__local/diagnostics` and confirm `overallStatus = connected`, `publicTablesCount = 53`, `bucketCount = 5`, `rlsCoveragePercent = 100%`, and `missingTenantPolicyWarnings = []`.
3. `supabase/ONE_CLICK_SETUP.sql` already includes the `0008` RBAC/RLS/Storage fixes (`director` governance parity without escalating `management`, separate `is_super_admin()` checks, `student-documents` upload RLS, `branding-assets` director/management write policy, and `search_path` hardening on `storage_path_org_id()`).
4. Provision your institute record (via `/super-admin` or `seed.sql`) and promote your personal operator account in `public.platform_admins`.

