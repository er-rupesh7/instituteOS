-- CoachHub / InstituteOS Migration 0005:
-- Manual Payment System, White-Label Branding, Platform Settings & Storage RLS Policies

-- ============================================================================
-- 1. WHITE-LABEL ORGANIZATION BRANDING
-- ============================================================================

CREATE TABLE public.organization_branding (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  institute_name text NOT NULL,
  short_name text NOT NULL,
  logo_url text,
  favicon_url text,
  primary_color text NOT NULL DEFAULT '#1d4ed8',
  secondary_color text NOT NULL DEFAULT '#0f172a',
  theme_mode text NOT NULL DEFAULT 'light' CHECK (theme_mode IN ('light', 'dark', 'system')),
  login_title text NOT NULL DEFAULT 'Welcome Back',
  login_subtitle text NOT NULL DEFAULT 'Sign in to access your institute portal',
  header_tagline text NOT NULL DEFAULT '',
  website_title text NOT NULL DEFAULT '',
  website_description text NOT NULL DEFAULT '',
  contact_email text,
  contact_phone text,
  address text,
  social_links_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  default_locale text NOT NULL DEFAULT 'en' CHECK (default_locale IN ('en', 'hi', 'mr')),
  available_locales text[] NOT NULL DEFAULT ARRAY['en', 'hi', 'mr']::text[],
  receipt_footer_text text NOT NULL DEFAULT 'This is a computer-generated fee receipt.',
  report_header_text text NOT NULL DEFAULT '',
  notification_sender_name text NOT NULL DEFAULT '',
  custom_domain text UNIQUE,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_organization_branding_updated_at
BEFORE UPDATE ON public.organization_branding
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.organization_branding ENABLE ROW LEVEL SECURITY;

-- Public microsite & login page can read branding of active organizations
CREATE POLICY "org_branding_public_select" ON public.organization_branding
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.status = 'active'
    )
    OR public.is_org_member(organization_id)
  );

CREATE POLICY "org_branding_admin_write" ON public.organization_branding
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- ============================================================================
-- 2. INSTITUTE MANUAL PAYMENT SETTINGS
-- ============================================================================

CREATE TABLE public.institute_payment_settings (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  upi_id text,
  account_holder_name text NOT NULL DEFAULT '',
  bank_account_number text,
  ifsc_code text,
  bank_name text,
  upi_qr_storage_path text,
  payment_instructions text NOT NULL DEFAULT 'Pay via UPI or Bank Transfer and submit your UTR/transaction reference below for verification.',
  accepted_methods text[] NOT NULL DEFAULT ARRAY['upi', 'bank_transfer', 'cash']::text[],
  require_payment_proof boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_institute_payment_settings_updated_at
BEFORE UPDATE ON public.institute_payment_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.institute_payment_settings ENABLE ROW LEVEL SECURITY;

-- Any active org member (student, parent, staff) can view institute payment details to pay fees
CREATE POLICY "institute_payment_settings_member_select" ON public.institute_payment_settings
  FOR SELECT USING (public.is_org_member(organization_id));

CREATE POLICY "institute_payment_settings_admin_write" ON public.institute_payment_settings
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- ============================================================================
-- 3. FEE INVOICES & MANUAL PAYMENT TRANSACTIONS HARDENING
-- ============================================================================

ALTER TABLE public.fee_invoices
  ADD COLUMN IF NOT EXISTS invoice_number text,
  ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT 'Course Fee Invoice';

CREATE UNIQUE INDEX IF NOT EXISTS idx_fee_invoices_org_number
  ON public.fee_invoices(organization_id, invoice_number)
  WHERE invoice_number IS NOT NULL;

ALTER TABLE public.fee_invoices DROP CONSTRAINT IF EXISTS fee_invoices_status_check;
ALTER TABLE public.fee_invoices
  ADD CONSTRAINT fee_invoices_status_check
  CHECK (status IN ('pending', 'partial', 'paid', 'overpaid', 'overdue', 'waived'));

-- Evolve fee_payments for Manual Verification + Future Gateway Provider Abstraction
ALTER TABLE public.fee_payments
  DROP CONSTRAINT IF EXISTS fee_payments_payment_method_check,
  DROP CONSTRAINT IF EXISTS fee_payments_status_check;

ALTER TABLE public.fee_payments
  ADD COLUMN IF NOT EXISTS provider_code text NOT NULL DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS utr_reference text,
  ADD COLUMN IF NOT EXISTS payment_date date NOT NULL DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS proof_storage_path text,
  ADD COLUMN IF NOT EXISTS submitted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rejection_reason text,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS idempotency_key text;

ALTER TABLE public.fee_payments
  ADD CONSTRAINT fee_payments_payment_method_check
  CHECK (payment_method IN ('upi', 'bank_transfer', 'cash', 'cheque', 'razorpay'));

ALTER TABLE public.fee_payments
  ADD CONSTRAINT fee_payments_status_check
  CHECK (status IN ('pending_verification', 'received', 'rejected', 'pending', 'captured', 'failed', 'refunded'));

-- Prevent duplicate UTR references per organization for active/pending payments
CREATE UNIQUE INDEX IF NOT EXISTS idx_fee_payments_org_utr_unique
  ON public.fee_payments(organization_id, lower(utr_reference))
  WHERE utr_reference IS NOT NULL AND status IN ('pending_verification', 'received', 'captured');

CREATE UNIQUE INDEX IF NOT EXISTS idx_fee_payments_org_idempotency
  ON public.fee_payments(organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_fee_payments_org_status
  ON public.fee_payments(organization_id, status, submitted_at DESC);

-- RLS for students/parents to submit manual payments ONLY as pending_verification for their own invoices
-- and NEVER approve or mark received
CREATE POLICY "fee_payments_student_parent_insert" ON public.fee_payments
  FOR INSERT WITH CHECK (
    status = 'pending_verification'
    AND provider_code = 'manual'
    AND verified_by IS NULL
    AND verified_at IS NULL
    AND (
      public.is_student_self(organization_id, student_id)
      OR public.is_linked_parent(organization_id, student_id)
      OR public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor'])
    )
  );

CREATE POLICY "fee_payments_admin_manage" ON public.fee_payments
  FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- ============================================================================
-- 4. SUPER ADMIN GLOBAL PLATFORM SETTINGS
-- ============================================================================

CREATE TABLE public.platform_settings (
  key text PRIMARY KEY CHECK (key ~ '^[a-z0-9_.-]+$'),
  value_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  description text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_platform_settings_updated_at
BEFORE UPDATE ON public.platform_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "platform_settings_super_admin_only" ON public.platform_settings
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

INSERT INTO public.platform_settings (key, value_json, description)
VALUES
  ('default_features', '{"manual_payments": true, "proctoring": true, "white_label": true, "dpp_generator": true}'::jsonb, 'Global default feature toggles for new institutes'),
  ('support_contact', '{"email": "support@coachhub.local", "phone": "+910000000000"}'::jsonb, 'Platform operator support details')
ON CONFLICT (key) DO NOTHING;

-- ============================================================================
-- 5. PRIVATE STORAGE BUCKET & STORAGE.OBJECTS RLS POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('payment-proofs', 'payment-proofs', false),
  ('branding-assets', 'branding-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Helper: extract leading org UUID from storage path "<org_id>/..."
CREATE OR REPLACE FUNCTION public.storage_path_org_id(object_name text)
RETURNS uuid
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
  first_segment text;
BEGIN
  first_segment := split_part(object_name, '/', 1);
  RETURN first_segment::uuid;
EXCEPTION WHEN others THEN
  RETURN NULL;
END;
$$;

-- payment-proofs: strictly private, org member upload into own folder, admin/owner or uploader read
CREATE POLICY "payment_proofs_org_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'payment-proofs'
    AND public.is_org_member(public.storage_path_org_id(name))
  );

CREATE POLICY "payment_proofs_org_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'payment-proofs'
    AND (
      public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'admin'])
      OR owner = auth.uid()
    )
  );

-- proctoring-snapshots: strictly private, student inserts for org, only org owner/admin reads
CREATE POLICY "proctoring_snapshots_bucket_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'proctoring-snapshots'
    AND public.is_org_member(public.storage_path_org_id(name))
  );

CREATE POLICY "proctoring_snapshots_bucket_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'proctoring-snapshots'
    AND public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'admin'])
  );

-- student-documents: strictly private
CREATE POLICY "student_documents_bucket_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'student-documents'
    AND (
      public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'admin', 'counsellor'])
      OR owner = auth.uid()
    )
  );

-- branding-assets: public read, only org owner/admin can upload/update inside own org folder
CREATE POLICY "branding_assets_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'branding-assets');

CREATE POLICY "branding_assets_admin_write" ON storage.objects
  FOR ALL USING (
    bucket_id = 'branding-assets'
    AND public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'admin'])
  )
  WITH CHECK (
    bucket_id = 'branding-assets'
    AND public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'admin'])
  );
