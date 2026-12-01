# CoachHub / InstituteOS — Supabase Setup & Studio Guide

This project is pre-configured for **credential-free development**. Adding your Supabase project keys later is all that is required to activate authentication, multi-tenant database storage, RLS isolation, and private file uploads.

---

## 1. Create Your Supabase Project

1. Sign in to Supabase and click **New Project**.
2. Choose your organization, set a strong database password, and select the region closest to your students (e.g., `ap-south-1` Mumbai).
3. Once provisioned, open **Project Settings → API** and note:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon / public key** → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role key** → `SUPABASE_SERVICE_ROLE_KEY` (keep strictly server-side; never expose in client bundles or commit to Git).

---

## 2. Configure Local Environment (`.env.local`)

1. Copy the template:
   ```bash
   cp .env.example .env.local
   ```
2. Fill in your Supabase keys in `.env.local`:
   ```env
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   INSTITUTE_CONFIG_PATH=config/institute.config.json
   PAYMENT_PROVIDER=manual

   NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR-ANON-KEY
   SUPABASE_SERVICE_ROLE_KEY=YOUR-SERVICE-ROLE-KEY
   DATABASE_URL=postgresql://postgres:YOUR-DB-PASSWORD@db.YOUR-PROJECT.supabase.co:5432/postgres
   ```
3. Verify `.env.local` is ignored by Git (`git status` should never list `.env.local`).

---

## 3. Apply Database Migrations & Optional Seed Data

Apply the SQL migrations in exact numerical order via **Supabase CLI** or **Supabase Studio → SQL Editor**:

1. `supabase/migrations/202612010001_core_tenancy_rbac.sql`
2. `supabase/migrations/202612010002_crm_consent_students.sql`
3. `supabase/migrations/202612010003_assessment_proctoring.sql`
4. `supabase/migrations/202612010004_leveling_scholarships_academics_fees.sql`
5. `supabase/migrations/202612010005_manual_payments_branding_superadmin.sql`
6. `supabase/migrations/202612010006_institute_public_cms_and_hardening.sql`
7. `supabase/migrations/202612010007_local_diagnostics_rpc.sql`
8. *(Optional for local/staging demo)* `supabase/seed.sql`

With Supabase CLI linked (`supabase link --project-ref YOUR_REF`):
```bash
supabase db push --dry-run
supabase db push
```

> **Note (IPv6-Only Direct Host)**: Direct PostgreSQL connections on `db.<ref>.supabase.co:5432` resolve to IPv6 only. If your local network does not route IPv6 (`TCP_POSTGRES_ERR: timeout`), apply migrations via **Supabase Studio → SQL Editor** in exact `0001`–`0007` order, or pass your project's IPv4 Session Pooler URL to Supabase CLI. Full audit details live in [SUPABASE_LIVE_AUDIT.md](./SUPABASE_LIVE_AUDIT.md).

---

## 4. Configure Authentication Providers

In **Supabase Studio → Authentication → Providers**:
- **Email**: Enabled (used by Institute Owners, Admins, Teachers, Counsellors, and Super Admin).
- **Phone (SMS OTP)**: Enable and attach an SMS provider (e.g., Twilio / MSG91 / custom hook) for Student and Parent OTP login.

---

## 5. Promote Your Platform Super Admin Account

Super Admin access is strictly isolated from institute memberships:
1. Create your personal operator account via Supabase Auth (or `/en/login/staff` after registering).
2. Copy your user UUID from **Supabase Studio → Authentication → Users**.
3. Insert one row in **SQL Editor**:
   ```sql
   INSERT INTO public.platform_admins (user_id, email, is_active)
   VALUES ('YOUR-USER-UUID', 'your-email@domain.com', true);
   ```
4. Sign in and visit `/en/super-admin`.

---

## 6. Inspecting & Managing Data in Supabase Studio

- **Table Editor**: Browse tenant-scoped tables (`organizations`, `organization_branding`, `institute_payment_settings`, `fee_invoices`, `fee_payments`, `students`, `audit_logs`). Every tenant row carries `organization_id`.
- **Database → Policies (RLS)**: Inspect active Row Level Security policies on every table and test queries under specific JWT roles (`Impersonate User` in SQL Editor).
- **Storage**:
  - Private buckets (`public = false`): `payment-proofs`, `proctoring-snapshots`, `student-documents`, `fee-receipts` (accessible only via server-minted short-lived signed URLs).
  - Public bucket (`public = true`): `branding-assets` (institute logos/favicons).
- **Logs & Audit**: Query `public.audit_logs` ordered by `created_at DESC` for immutable security and financial verification trails.

---

## 7. Local Developer Control Center (`/__local/diagnostics`)

When running locally in development mode (`NODE_ENV === "development"`):

1. Open `/__local/diagnostics` (or `/api/__local/diagnostics`) in your browser.
2. Inspect live connection health (PostgreSQL, Auth, Storage, Realtime), aggregate non-PII institute stats, a collapsible read-only Database Schema Explorer (requiring migration `0007`), repository migration inventory (`0001`–`0007`), storage buckets, and tenant RLS verification checks.
3. **Production Security Lockout**: In non-development builds (`NODE_ENV !== "development"`), middleware (`src/middleware.ts`), page (`src/app/__local/diagnostics/page.tsx`), and API (`src/app/api/__local/diagnostics/route.ts`) all return HTTP **404**, `robots.ts` disallows `/__local`, and no secrets, env values, or student PII are ever surfaced.
