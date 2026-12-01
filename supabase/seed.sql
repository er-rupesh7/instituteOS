-- CoachHub / InstituteOS Local Development Seed Data
-- Safe to run repeatedly (idempotent ON CONFLICT DO NOTHING).
-- Does NOT create real user credentials; link auth users via Supabase Studio or /onboarding.

INSERT INTO public.organizations (id, name, slug, primary_color, default_locale, status)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  'Apex Science Academy',
  'demo-academy',
  '#1d4ed8',
  'en',
  'active'
)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.organization_branding (
  organization_id,
  institute_name,
  short_name,
  primary_color,
  secondary_color,
  login_title,
  login_subtitle,
  header_tagline,
  website_title,
  website_description,
  contact_email,
  contact_phone,
  address,
  default_locale
)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  'Apex Science Academy',
  'Apex',
  '#1d4ed8',
  '#0f172a',
  'Apex Science Academy Portal',
  'Sign in to access tests, DPPs, attendance, and fee receipts',
  'NEET • JEE • Foundation',
  'Apex Science Academy — Admissions & Scholarship Portal',
  'Structured coaching for NEET, JEE, and Foundation with transparent fee tracking and parent reports.',
  'admissions@apexacademy.local',
  '+919800000001',
  'FC Road, Pune, Maharashtra 411004',
  'en'
)
ON CONFLICT (organization_id) DO NOTHING;

INSERT INTO public.institute_payment_settings (
  organization_id,
  upi_id,
  account_holder_name,
  bank_account_number,
  ifsc_code,
  bank_name,
  payment_instructions,
  accepted_methods,
  require_payment_proof
)
VALUES (
  '10000000-0000-4000-8000-000000000001',
  'apexacademy@upi',
  'Apex Science Academy Trust',
  '50200012345678',
  'HDFC0000123',
  'HDFC Bank',
  'Pay using UPI (apexacademy@upi) or NEFT/IMPS. Enter the 12-digit UTR number after payment for verification within 24 hours.',
  ARRAY['upi', 'bank_transfer', 'cash']::text[],
  false
)
ON CONFLICT (organization_id) DO NOTHING;

INSERT INTO public.branches (id, organization_id, name, code, city, is_default)
VALUES (
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'Pune Main Campus',
  'PUNE-MAIN',
  'Pune',
  true
)
ON CONFLICT (organization_id, code) DO NOTHING;

INSERT INTO public.subjects (id, organization_id, name, code)
VALUES
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Physics', 'PHY'),
  ('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Chemistry', 'CHEM'),
  ('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', 'Mathematics', 'MATH')
ON CONFLICT (organization_id, code) DO NOTHING;

INSERT INTO public.fee_plans (id, organization_id, name, course_name, total_amount_inr, installments_json, is_active)
VALUES (
  '40000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'Arjuna JEE 1-Year Fee Plan',
  'Arjuna JEE Advanced',
  85000.00,
  '[{"installment":1,"amount":45000,"label":"Admission Installment"},{"installment":2,"amount":40000,"label":"Term 2 Installment"}]'::jsonb,
  true
)
ON CONFLICT DO NOTHING;
