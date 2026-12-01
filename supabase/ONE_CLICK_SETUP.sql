-- ============================================================================
-- InstituteOS / CoachHub — Consolidated One-Click Supabase Setup Script
-- ============================================================================
-- Target: Fresh, empty Supabase project (Dashboard -> SQL Editor -> Paste -> RUN)
-- Consolidates migrations 0001 through 0007 + 0008 RLS & Storage hardening:
--   - All 53 application tables across 6 domain groups (no duplicate ALTERs)
--   - Full Row Level Security (53/53 public tables) & strict tenant isolation
--   - RBAC separation: owner/director/admin vs management vs teacher vs counsellor vs student vs parent
--   - Separate Super Admin control (is_super_admin() NOT granted automatic student PII bypass)
--   - Storage buckets (4 strictly private + 1 public branding bucket) & hardened storage RLS
--   - Least-privileged read-only get_schema_diagnostics() RPC (service_role only)
--   - Essential initial config (SaaS plans + platform defaults + setup manifest)
--   - Trailing non-PII verification queries inspecting actual pg_catalog/storage state
--
-- IMPORTANT:
--   1. This script runs inside a single transaction (BEGIN ... COMMIT) using only
--      standard PostgreSQL/Supabase SQL (no psql meta-commands like \i or CLI hooks).
--   2. This script does NOT write fake rows into supabase_migrations.schema_migrations
--      so Supabase CLI migration history stays truthful. Instead, it records
--      `database_setup_manifest` inside public.platform_settings.
--   3. Optional demo/sample institute data (`demo-academy`) is separated at the bottom
--      and commented out by default so production projects stay clean.
-- ============================================================================

BEGIN;

-- ============================================================================
-- SECTION 1: EXTENSIONS & CORE TRIGGER HELPER
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- SECTION 2: GROUP A — PLATFORM ADMINS, SETTINGS & SAAS BILLING
-- ============================================================================

CREATE TABLE public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.platform_settings (
  key text PRIMARY KEY CHECK (key ~ '^[a-z0-9_.-]+$'),
  value_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  description text NOT NULL DEFAULT '',
  updated_by uuid, -- FK to public.profiles added after profiles table is created
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.saas_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9_]+$'),
  name text NOT NULL,
  price_monthly_inr integer NOT NULL CHECK (price_monthly_inr >= 0),
  price_yearly_inr integer NOT NULL CHECK (price_yearly_inr >= 0),
  max_students integer NOT NULL CHECK (max_students > 0),
  max_storage_gb integer NOT NULL CHECK (max_storage_gb > 0),
  features_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- SECTION 3: GROUP B — ORGANIZATIONS, BRANDING, BRANCHES, PROFILES & RBAC
-- ============================================================================

CREATE TABLE public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  custom_domain text UNIQUE,
  logo_url text,
  primary_color text NOT NULL DEFAULT '#1d4ed8',
  default_locale text NOT NULL DEFAULT 'en' CHECK (default_locale IN ('en', 'hi', 'mr')),
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  settings_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_organizations_updated_at
BEFORE UPDATE ON public.organizations
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.saas_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL UNIQUE REFERENCES public.organizations(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.saas_plans(id),
  status text NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'active', 'past_due', 'canceled')),
  current_period_start timestamptz NOT NULL DEFAULT now(),
  current_period_end timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  gateway_subscription_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_saas_subscriptions_updated_at
BEFORE UPDATE ON public.saas_subscriptions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  address text,
  city text,
  phone text,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE INDEX idx_branches_org ON public.branches(organization_id);

CREATE TABLE public.academic_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on > starts_on),
  UNIQUE (organization_id, name)
);

CREATE INDEX idx_academic_sessions_org ON public.academic_sessions(organization_id);

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  phone text,
  email text,
  preferred_locale text NOT NULL DEFAULT 'en' CHECK (preferred_locale IN ('en', 'hi', 'mr')),
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.platform_settings
  ADD CONSTRAINT fk_platform_settings_updated_by
  FOREIGN KEY (updated_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE TRIGGER trg_platform_settings_updated_at
BEFORE UPDATE ON public.platform_settings
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.organization_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  role text NOT NULL CHECK (
    role IN ('owner', 'director', 'admin', 'management', 'teacher', 'counsellor', 'student', 'parent')
  ),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id, role)
);

CREATE INDEX idx_org_memberships_org_user ON public.organization_memberships(organization_id, user_id);
CREATE INDEX idx_org_memberships_user ON public.organization_memberships(user_id);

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
  footer_text text NOT NULL DEFAULT 'All rights reserved.',
  custom_domain text UNIQUE,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_organization_branding_updated_at
BEFORE UPDATE ON public.organization_branding
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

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

-- ============================================================================
-- SECTION 4: GROUP C — PUBLIC INSTITUTE WEBSITE CMS, LEADS, STUDENTS & CONSENT
-- ============================================================================

CREATE TABLE public.website_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9-/]+$'),
  title text NOT NULL,
  content_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  seo_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_published boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, slug)
);

CREATE INDEX idx_website_pages_org ON public.website_pages(organization_id);

CREATE TRIGGER trg_website_pages_updated_at
BEFORE UPDATE ON public.website_pages
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.website_page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  page_id uuid NOT NULL REFERENCES public.website_pages(id) ON DELETE CASCADE,
  version_number integer NOT NULL CHECK (version_number >= 1),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  sections_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  change_summary text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, version_number)
);

CREATE INDEX idx_website_page_versions_org_page
  ON public.website_page_versions(organization_id, page_id, status);

CREATE TABLE public.public_courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  target_exam text NOT NULL,
  eligibility text NOT NULL DEFAULT '',
  batch_schedule text NOT NULL DEFAULT '',
  fee_summary text NOT NULL DEFAULT '',
  highlights_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_public_courses_org_pub
  ON public.public_courses(organization_id, is_published, display_order);

CREATE TRIGGER trg_public_courses_updated_at
BEFORE UPDATE ON public.public_courses
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.faculty_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  designation text NOT NULL DEFAULT 'Senior Faculty',
  subject_specialty text NOT NULL,
  qualification text NOT NULL DEFAULT '',
  experience_years integer NOT NULL DEFAULT 0 CHECK (experience_years >= 0),
  photo_url text,
  bio text NOT NULL DEFAULT '',
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_faculty_members_org_pub
  ON public.faculty_members(organization_id, is_published, display_order);

CREATE TRIGGER trg_faculty_members_updated_at
BEFORE UPDATE ON public.faculty_members
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  admission_no text,
  full_name text NOT NULL,
  phone text NOT NULL,
  dob date,
  is_minor boolean NOT NULL DEFAULT true,
  target_exam text,
  current_level text CHECK (current_level IN ('A+', 'A', 'B', 'C', 'D')),
  status text NOT NULL DEFAULT 'prospect' CHECK (status IN ('prospect', 'enrolled', 'inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, admission_no)
);

CREATE INDEX idx_students_org ON public.students(organization_id);
CREATE INDEX idx_students_user ON public.students(user_id);

CREATE TRIGGER trg_students_updated_at
BEFORE UPDATE ON public.students
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  phone text NOT NULL,
  email text,
  guardian_name text,
  guardian_phone text,
  interested_course text,
  target_exam text,
  current_class text,
  source text NOT NULL DEFAULT 'website',
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'contacted', 'test_scheduled', 'test_taken', 'offered', 'enrolled', 'lost')),
  tracking_code text,
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes text,
  converted_student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_leads_org_stage ON public.leads(organization_id, stage);
CREATE UNIQUE INDEX idx_leads_org_tracking_code
  ON public.leads(organization_id, tracking_code)
  WHERE tracking_code IS NOT NULL;

CREATE TRIGGER trg_leads_updated_at
BEFORE UPDATE ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.lead_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  activity_type text NOT NULL CHECK (activity_type IN ('call', 'whatsapp', 'email', 'visit', 'stage_change', 'note')),
  summary text NOT NULL,
  next_follow_up_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_lead_activities_lead ON public.lead_activities(organization_id, lead_id);

CREATE TABLE public.guardians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  phone text NOT NULL,
  email text,
  relationship text NOT NULL DEFAULT 'parent',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_guardians_org ON public.guardians(organization_id);
CREATE INDEX idx_guardians_user ON public.guardians(user_id);

CREATE TABLE public.student_guardians (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  guardian_id uuid NOT NULL REFERENCES public.guardians(id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, guardian_id)
);

CREATE INDEX idx_student_guardians_org ON public.student_guardians(organization_id, student_id);

CREATE TABLE public.consent_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  guardian_id uuid NOT NULL REFERENCES public.guardians(id) ON DELETE CASCADE,
  consent_type text NOT NULL CHECK (consent_type IN ('camera_proctoring', 'data_processing', 'terms', 'result_publication')),
  policy_version text NOT NULL,
  status text NOT NULL DEFAULT 'granted' CHECK (status IN ('granted', 'revoked')),
  verification_method text NOT NULL CHECK (verification_method IN ('otp', 'checkbox_signed')),
  ip_address text,
  user_agent text,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE INDEX idx_consent_records_student ON public.consent_records(organization_id, student_id, consent_type);

CREATE TABLE public.topper_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
  student_name text NOT NULL,
  exam_name text NOT NULL,
  rank_or_score text NOT NULL,
  achievement_year integer NOT NULL DEFAULT 2026,
  photo_url text,
  quote text NOT NULL DEFAULT '',
  publication_consent_granted boolean NOT NULL DEFAULT false,
  consent_record_id uuid REFERENCES public.consent_records(id) ON DELETE SET NULL,
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT is_published OR publication_consent_granted = true)
);

CREATE INDEX idx_topper_achievements_org_pub
  ON public.topper_achievements(organization_id, is_published, display_order);

CREATE TRIGGER trg_topper_achievements_updated_at
BEFORE UPDATE ON public.topper_achievements
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  author_role text NOT NULL CHECK (author_role IN ('student', 'parent')),
  cohort_label text NOT NULL DEFAULT '',
  quote text NOT NULL,
  rating integer NOT NULL DEFAULT 5 CHECK (rating >= 1 AND rating <= 5),
  publication_consent_granted boolean NOT NULL DEFAULT false,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT is_published OR publication_consent_granted = true)
);

CREATE INDEX idx_testimonials_org_pub ON public.testimonials(organization_id, is_published);

CREATE TABLE public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('admission', 'scholarship', 'upcoming_test', 'general')),
  cta_label text NOT NULL DEFAULT '',
  cta_href text NOT NULL DEFAULT '',
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  is_published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_announcements_org_pub ON public.announcements(organization_id, is_published, starts_at DESC);

-- ============================================================================
-- SECTION 5: GROUP D — QUESTION BANK, ANSWER KEYS, TESTS, ATTEMPTS & PROCTORING
-- ============================================================================

CREATE TABLE public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, code)
);

CREATE INDEX idx_subjects_org ON public.subjects(organization_id);

CREATE TABLE public.topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  parent_topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  chapter_name text NOT NULL DEFAULT '',
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_topics_org_subject ON public.topics(organization_id, subject_id);

CREATE TABLE public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE RESTRICT,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  question_type text NOT NULL CHECK (question_type IN ('single_choice', 'multiple_choice', 'numerical', 'integer')),
  difficulty text NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  stem_md text NOT NULL,
  options_json jsonb NOT NULL DEFAULT '[]'::jsonb, -- Array of { id, text_md } - NEVER includes answer flag
  marks_positive numeric(6,2) NOT NULL DEFAULT 4.00,
  marks_negative numeric(6,2) NOT NULL DEFAULT 1.00,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_questions_org_subject_topic ON public.questions(organization_id, subject_id, topic_id);

CREATE TRIGGER trg_questions_updated_at
BEFORE UPDATE ON public.questions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Physically isolated table for answer keys & explanations (STAFF ONLY RLS)
CREATE TABLE public.question_answer_keys (
  question_id uuid PRIMARY KEY REFERENCES public.questions(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  correct_answer_json jsonb NOT NULL,
  explanation_md text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_question_answer_keys_org ON public.question_answer_keys(organization_id);

CREATE TRIGGER trg_question_answer_keys_updated_at
BEFORE UPDATE ON public.question_answer_keys
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.tests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  academic_session_id uuid REFERENCES public.academic_sessions(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  test_type text NOT NULL CHECK (test_type IN ('admission', 'scholarship', 'practice', 'mock', 'remedial')),
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 360),
  starts_at timestamptz,
  ends_at timestamptz,
  shuffle_questions boolean NOT NULL DEFAULT true,
  shuffle_options boolean NOT NULL DEFAULT true,
  proctoring_enabled boolean NOT NULL DEFAULT false,
  snapshot_interval_sec integer NOT NULL DEFAULT 45 CHECK (snapshot_interval_sec >= 15 AND snapshot_interval_sec <= 300),
  max_tab_switches integer NOT NULL DEFAULT 3 CHECK (max_tab_switches >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'closed')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX idx_tests_org_status ON public.tests(organization_id, status);

CREATE TRIGGER trg_tests_updated_at
BEFORE UPDATE ON public.tests
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.test_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  title text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  marks_positive_override numeric(6,2),
  marks_negative_override numeric(6,2)
);

CREATE INDEX idx_test_sections_test ON public.test_sections(organization_id, test_id);

CREATE TABLE public.test_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  section_id uuid REFERENCES public.test_sections(id) ON DELETE SET NULL,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  marks_positive numeric(6,2) NOT NULL DEFAULT 4.00,
  marks_negative numeric(6,2) NOT NULL DEFAULT 1.00,
  UNIQUE (test_id, question_id)
);

CREATE INDEX idx_test_questions_test ON public.test_questions(organization_id, test_id);

CREATE TABLE public.test_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.tests(id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('not_started', 'in_progress', 'submitted', 'evaluated', 'invalidated')),
  proctoring_status text NOT NULL DEFAULT 'not_required' CHECK (proctoring_status IN ('not_required', 'pending_review', 'cleared', 'flagged')),
  shuffle_seed text NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  server_deadline_at timestamptz NOT NULL,
  submitted_at timestamptz,
  evaluated_at timestamptz,
  integrity_risk_score integer NOT NULL DEFAULT 0 CHECK (integrity_risk_score >= 0),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (test_id, student_id)
);

CREATE INDEX idx_test_attempts_org_test ON public.test_attempts(organization_id, test_id);
CREATE INDEX idx_test_attempts_student ON public.test_attempts(organization_id, student_id);

CREATE TABLE public.attempt_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  attempt_id uuid NOT NULL REFERENCES public.test_attempts(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.questions(id) ON DELETE RESTRICT,
  selected_answer_json jsonb,
  is_marked_for_review boolean NOT NULL DEFAULT false,
  time_spent_sec integer NOT NULL DEFAULT 0 CHECK (time_spent_sec >= 0),
  client_sequence integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attempt_id, question_id)
);

CREATE INDEX idx_attempt_answers_attempt ON public.attempt_answers(organization_id, attempt_id);

CREATE TABLE public.attempt_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  attempt_id uuid NOT NULL UNIQUE REFERENCES public.test_attempts(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  test_id uuid NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  total_marks numeric(8,2) NOT NULL,
  max_marks numeric(8,2) NOT NULL,
  percentage numeric(5,2) NOT NULL,
  correct_count integer NOT NULL DEFAULT 0,
  wrong_count integer NOT NULL DEFAULT 0,
  unattempted_count integer NOT NULL DEFAULT 0,
  percentile numeric(5,2),
  rank integer,
  topic_breakdown_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_attempt_results_org_test ON public.attempt_results(organization_id, test_id);
CREATE INDEX idx_attempt_results_student ON public.attempt_results(organization_id, student_id);

CREATE TABLE public.proctoring_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  attempt_id uuid NOT NULL REFERENCES public.test_attempts(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('tab_switch', 'window_blur', 'fullscreen_exit', 'camera_denied', 'offline_gap', 'device_check_passed')),
  severity integer NOT NULL DEFAULT 1 CHECK (severity >= 1 AND severity <= 10),
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_proctoring_events_attempt ON public.proctoring_events(organization_id, attempt_id);

CREATE TABLE public.proctoring_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  attempt_id uuid NOT NULL REFERENCES public.test_attempts(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT now(),
  upload_status text NOT NULL DEFAULT 'uploaded' CHECK (upload_status IN ('pending', 'uploaded', 'failed', 'purged')),
  retention_expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days')
);

CREATE INDEX idx_proctoring_snapshots_attempt ON public.proctoring_snapshots(organization_id, attempt_id);

-- ============================================================================
-- SECTION 6: GROUP E & F — LEVELING, SCHOLARSHIPS, ACADEMICS, FEES & AUDIT
-- ============================================================================

CREATE TABLE public.level_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  version_number integer NOT NULL DEFAULT 1,
  bands_json jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_level_policies_org ON public.level_policies(organization_id);

CREATE TABLE public.student_level_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  attempt_id uuid REFERENCES public.test_attempts(id) ON DELETE SET NULL,
  policy_id uuid REFERENCES public.level_policies(id) ON DELETE SET NULL,
  policy_version integer NOT NULL DEFAULT 1,
  assigned_level text NOT NULL CHECK (assigned_level IN ('A+', 'A', 'B', 'C', 'D')),
  assigned_by text NOT NULL CHECK (assigned_by IN ('system', 'admin_override')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_student_level_assignments_org_student ON public.student_level_assignments(organization_id, student_id);

CREATE TABLE public.scholarship_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  version_number integer NOT NULL DEFAULT 1,
  slabs_json jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX idx_scholarship_policies_org ON public.scholarship_policies(organization_id);

CREATE TABLE public.scholarship_awards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  attempt_id uuid NOT NULL REFERENCES public.test_attempts(id) ON DELETE RESTRICT,
  policy_id uuid NOT NULL REFERENCES public.scholarship_policies(id) ON DELETE RESTRICT,
  policy_version integer NOT NULL,
  recommended_percent numeric(5,2) NOT NULL CHECK (recommended_percent >= 0 AND recommended_percent <= 100),
  approved_percent numeric(5,2) CHECK (approved_percent >= 0 AND approved_percent <= 100),
  status text NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'adjusted', 'rejected')),
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (attempt_id)
);

CREATE INDEX idx_scholarship_awards_org ON public.scholarship_awards(organization_id, status);

CREATE TRIGGER trg_scholarship_awards_updated_at
BEFORE UPDATE ON public.scholarship_awards
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.student_weak_topics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  topic_id uuid NOT NULL REFERENCES public.topics(id) ON DELETE CASCADE,
  rolling_accuracy numeric(5,2) NOT NULL CHECK (rolling_accuracy >= 0 AND rolling_accuracy <= 100),
  attempts_count integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'identified' CHECK (status IN ('identified', 'in_remedial', 'resolved')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, topic_id)
);

CREATE INDEX idx_student_weak_topics_org ON public.student_weak_topics(organization_id, student_id);

CREATE TABLE public.remedial_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  mentor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL,
  weak_topic_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  recommended_dpp_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  target_retest_date date,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_remedial_plans_org_student ON public.remedial_plans(organization_id, student_id);

CREATE TRIGGER trg_remedial_plans_updated_at
BEFORE UPDATE ON public.remedial_plans
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  academic_session_id uuid REFERENCES public.academic_sessions(id) ON DELETE SET NULL,
  name text NOT NULL,
  course_name text NOT NULL,
  target_level text CHECK (target_level IN ('A+', 'A', 'B', 'C', 'D')),
  capacity integer NOT NULL DEFAULT 60 CHECK (capacity > 0),
  primary_teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  schedule_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_batches_org ON public.batches(organization_id);

CREATE TABLE public.batch_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  enrolled_on date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'transferred', 'withdrawn')),
  UNIQUE (batch_id, student_id)
);

CREATE INDEX idx_batch_enrollments_org ON public.batch_enrollments(organization_id, batch_id);

CREATE TABLE public.attendance_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  session_date date NOT NULL,
  marked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (batch_id, session_date)
);

CREATE INDEX idx_attendance_sessions_org ON public.attendance_sessions(organization_id, batch_id);

CREATE TABLE public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.attendance_sessions(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('present', 'absent', 'late', 'excused')),
  remarks text,
  UNIQUE (session_id, student_id)
);

CREATE INDEX idx_attendance_records_student ON public.attendance_records(organization_id, student_id);

CREATE TABLE public.dpps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  topic_id uuid REFERENCES public.topics(id) ON DELETE SET NULL,
  title text NOT NULL,
  target_level text CHECK (target_level IN ('A+', 'A', 'B', 'C', 'D')),
  question_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  due_date date,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_dpps_org ON public.dpps(organization_id);

CREATE TABLE public.dpp_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  dpp_id uuid NOT NULL REFERENCES public.dpps(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  answers_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  score numeric(8,2),
  max_score numeric(8,2),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (dpp_id, student_id)
);

CREATE INDEX idx_dpp_submissions_student ON public.dpp_submissions(organization_id, student_id);

CREATE TABLE public.fee_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  course_name text NOT NULL,
  total_amount_inr numeric(10,2) NOT NULL CHECK (total_amount_inr >= 0),
  installments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fee_plans_org ON public.fee_plans(organization_id);

CREATE TABLE public.fee_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  invoice_number text,
  title text NOT NULL DEFAULT 'Course Fee Invoice',
  fee_plan_id uuid REFERENCES public.fee_plans(id) ON DELETE SET NULL,
  scholarship_award_id uuid REFERENCES public.scholarship_awards(id) ON DELETE SET NULL,
  gross_amount_inr numeric(10,2) NOT NULL CHECK (gross_amount_inr >= 0),
  discount_amount_inr numeric(10,2) NOT NULL DEFAULT 0 CHECK (discount_amount_inr >= 0),
  net_amount_inr numeric(10,2) NOT NULL CHECK (net_amount_inr >= 0),
  paid_amount_inr numeric(10,2) NOT NULL DEFAULT 0 CHECK (paid_amount_inr >= 0),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'overpaid', 'overdue', 'waived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fee_invoices_org_student ON public.fee_invoices(organization_id, student_id);
CREATE UNIQUE INDEX idx_fee_invoices_org_number
  ON public.fee_invoices(organization_id, invoice_number)
  WHERE invoice_number IS NOT NULL;

CREATE TABLE public.fee_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES public.fee_invoices(id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  amount_inr numeric(10,2) NOT NULL CHECK (amount_inr > 0),
  payment_method text NOT NULL CHECK (payment_method IN ('upi', 'bank_transfer', 'cash', 'cheque', 'razorpay')),
  provider_code text NOT NULL DEFAULT 'manual',
  utr_reference text,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  proof_storage_path text,
  submitted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  verified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  rejection_reason text,
  notes text,
  idempotency_key text,
  gateway_payment_id text,
  gateway_event_id text UNIQUE,
  status text NOT NULL DEFAULT 'pending_verification' CHECK (
    status IN ('pending_verification', 'received', 'rejected', 'pending', 'captured', 'failed', 'refunded')
  ),
  verified_at timestamptz,
  receipt_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fee_payments_org_invoice ON public.fee_payments(organization_id, invoice_id);
CREATE UNIQUE INDEX idx_fee_payments_org_utr_unique
  ON public.fee_payments(organization_id, lower(utr_reference))
  WHERE utr_reference IS NOT NULL AND status IN ('pending_verification', 'received', 'captured');
CREATE UNIQUE INDEX idx_fee_payments_org_idempotency
  ON public.fee_payments(organization_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX idx_fee_payments_org_status
  ON public.fee_payments(organization_id, status, submitted_at DESC);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'in_app' CHECK (channel IN ('in_app', 'email', 'sms', 'whatsapp')),
  template_code text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'read')),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_recipient ON public.notifications(organization_id, recipient_user_id, status);

-- Append-only immutable audit log
CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  before_json jsonb,
  after_json jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_org_created ON public.audit_logs(organization_id, created_at DESC);

-- ============================================================================
-- SECTION 7: RLS SECURITY HELPER FUNCTIONS (STRICT ISOLATION & SEARCH PATH)
-- ============================================================================

-- Separate platform Super Admin check
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins
    WHERE user_id = auth.uid() AND is_active = true
  );
$$;

-- Strict organization membership check (does NOT silently grant student PII to Super Admin)
CREATE OR REPLACE FUNCTION public.is_org_member(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT p_org_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.organization_memberships
    WHERE organization_id = p_org_id
      AND user_id = auth.uid()
      AND status = 'active'
  );
$$;

-- Strict organization role check
CREATE OR REPLACE FUNCTION public.has_org_role(p_org_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT p_org_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.organization_memberships
    WHERE organization_id = p_org_id
      AND user_id = auth.uid()
      AND status = 'active'
      AND role = ANY(p_roles)
  );
$$;

-- Linked guardian verification for minor/child protection
CREATE OR REPLACE FUNCTION public.is_linked_parent(p_org_id uuid, p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.student_guardians sg
    JOIN public.guardians g ON g.id = sg.guardian_id
    WHERE sg.organization_id = p_org_id
      AND sg.student_id = p_student_id
      AND g.user_id = auth.uid()
  );
$$;

-- Self-student verification
CREATE OR REPLACE FUNCTION public.is_student_self(p_org_id uuid, p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = p_student_id
      AND s.organization_id = p_org_id
      AND s.user_id = auth.uid()
  );
$$;

-- Safe storage object prefix org UUID extraction ("<org_uuid>/folder/file")
CREATE OR REPLACE FUNCTION public.storage_path_org_id(object_name text)
RETURNS uuid
LANGUAGE plpgsql
STABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  segments text[];
BEGIN
  IF object_name IS NULL THEN
    RETURN NULL;
  END IF;
  segments := regexp_split_to_array(object_name, '/');
  IF array_length(segments, 1) < 2 THEN
    RETURN NULL;
  END IF;
  RETURN segments[1]::uuid;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$;

-- ============================================================================
-- SECTION 8: ENABLE ROW LEVEL SECURITY ON ALL 53 PUBLIC TABLES
-- ============================================================================

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_branding ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.institute_payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_page_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topper_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proctoring_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proctoring_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.level_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_level_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scholarship_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scholarship_awards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_weak_topics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.remedial_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.batch_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dpps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dpp_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fee_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- SECTION 9: RLS POLICIES (WITH DIRECTOR / MANAGEMENT SEPARATION & 0008 HARDENING)
-- ============================================================================

-- 9.1 Platform & SaaS
CREATE POLICY "platform_admins_select" ON public.platform_admins
  FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());

CREATE POLICY "platform_settings_super_admin_only" ON public.platform_settings
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "saas_plans_select" ON public.saas_plans
  FOR SELECT USING (is_active = true OR public.is_super_admin());
CREATE POLICY "saas_plans_admin_all" ON public.saas_plans
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

CREATE POLICY "saas_subscriptions_select" ON public.saas_subscriptions
  FOR SELECT USING (
    public.is_super_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin'])
  );
CREATE POLICY "saas_subscriptions_admin_write" ON public.saas_subscriptions
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- 9.2 Organizations, Branding, Branches, Sessions, Profiles & Memberships
CREATE POLICY "organizations_select" ON public.organizations
  FOR SELECT USING (
    status = 'active'
    OR public.is_org_member(id)
    OR public.is_super_admin()
  );
CREATE POLICY "organizations_insert" ON public.organizations
  FOR INSERT WITH CHECK (public.is_super_admin());
CREATE POLICY "organizations_update" ON public.organizations
  FOR UPDATE USING (
    public.is_super_admin()
    OR public.has_org_role(id, ARRAY['owner', 'director', 'admin'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_org_role(id, ARRAY['owner', 'director', 'admin'])
  );

CREATE POLICY "org_branding_public_select" ON public.organization_branding
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.status = 'active'
    )
    OR public.is_org_member(organization_id)
    OR public.is_super_admin()
  );
CREATE POLICY "org_branding_admin_write" ON public.organization_branding
  FOR ALL USING (
    public.is_super_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin'])
  );

CREATE POLICY "institute_payment_settings_member_select" ON public.institute_payment_settings
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "institute_payment_settings_admin_write" ON public.institute_payment_settings
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "branches_select" ON public.branches
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "branches_write" ON public.branches
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "academic_sessions_select" ON public.academic_sessions
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "academic_sessions_write" ON public.academic_sessions
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "profiles_select_self_or_staff" ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.organization_memberships m_self
      JOIN public.organization_memberships m_target
        ON m_self.organization_id = m_target.organization_id
      WHERE m_self.user_id = auth.uid()
        AND m_self.status = 'active'
        AND m_self.role IN ('owner', 'director', 'admin', 'management', 'teacher', 'counsellor')
        AND m_target.user_id = profiles.id
    )
  );
CREATE POLICY "profiles_upsert_self" ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

CREATE POLICY "memberships_select" ON public.organization_memberships
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.is_super_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'teacher', 'counsellor'])
  );
-- Strictly owner/director/admin or super_admin manage memberships (NOT management employees)
CREATE POLICY "memberships_manage" ON public.organization_memberships
  FOR ALL USING (
    public.is_super_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin'])
  )
  WITH CHECK (
    public.is_super_admin()
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin'])
  );

-- 9.3 Public Institute Website CMS
CREATE POLICY "website_pages_select" ON public.website_pages
  FOR SELECT USING (
    is_published = true
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "website_pages_write" ON public.website_pages
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

CREATE POLICY "website_page_versions_public_published" ON public.website_page_versions
  FOR SELECT USING (
    (status = 'published' AND EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.status = 'active'
    ))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "website_page_versions_staff_write" ON public.website_page_versions
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

CREATE POLICY "public_courses_select" ON public.public_courses
  FOR SELECT USING (
    (is_published = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "public_courses_write" ON public.public_courses
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

CREATE POLICY "faculty_members_select" ON public.faculty_members
  FOR SELECT USING (
    (is_published = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "faculty_members_write" ON public.faculty_members
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

CREATE POLICY "topper_achievements_select" ON public.topper_achievements
  FOR SELECT USING (
    (is_published = true AND publication_consent_granted = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "topper_achievements_write" ON public.topper_achievements
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

CREATE POLICY "testimonials_select" ON public.testimonials
  FOR SELECT USING (
    (is_published = true AND publication_consent_granted = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "testimonials_write" ON public.testimonials
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

CREATE POLICY "announcements_select" ON public.announcements
  FOR SELECT USING (
    (is_published = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "announcements_write" ON public.announcements
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

-- 9.4 CRM Leads, Students, Guardians & Consent
CREATE POLICY "leads_staff_all" ON public.leads
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']));

CREATE POLICY "lead_activities_staff_all" ON public.lead_activities
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']));

CREATE POLICY "students_select" ON public.students
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'teacher', 'counsellor'])
    OR user_id = auth.uid()
    OR public.is_linked_parent(organization_id, id)
  );
CREATE POLICY "students_staff_write" ON public.students
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']));

CREATE POLICY "guardians_select" ON public.guardians
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor'])
    OR user_id = auth.uid()
  );
CREATE POLICY "guardians_staff_write" ON public.guardians
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']));

CREATE POLICY "student_guardians_select" ON public.student_guardians
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "student_guardians_staff_write" ON public.student_guardians
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor']));

CREATE POLICY "consent_records_select" ON public.consent_records
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "consent_records_insert_guardian_or_staff" ON public.consent_records
  FOR INSERT WITH CHECK (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor'])
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "consent_records_update_guardian_or_staff" ON public.consent_records
  FOR UPDATE USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin'])
    OR public.is_linked_parent(organization_id, student_id)
  )
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin'])
    OR public.is_linked_parent(organization_id, student_id)
  );

-- 9.5 Question Bank, Tests, Attempts & Proctoring
CREATE POLICY "subjects_select" ON public.subjects FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "subjects_staff" ON public.subjects FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "topics_select" ON public.topics FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "topics_staff" ON public.topics FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "questions_staff_all" ON public.questions FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

-- CRITICAL: question_answer_keys strictly academic staff only (never students/parents/counsellors/management)
CREATE POLICY "question_answer_keys_staff_only" ON public.question_answer_keys FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "tests_select" ON public.tests FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'teacher', 'counsellor'])
    OR (status = 'published' AND public.is_org_member(organization_id))
  );
CREATE POLICY "tests_staff_write" ON public.tests FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "test_sections_select" ON public.test_sections FOR SELECT
  USING (public.is_org_member(organization_id));
CREATE POLICY "test_sections_staff_write" ON public.test_sections FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "test_questions_staff" ON public.test_questions FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "test_attempts_select" ON public.test_attempts FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
-- Proctoring status / invalidation writes strictly director/owner/admin
CREATE POLICY "test_attempts_staff_write" ON public.test_attempts FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "attempt_answers_select" ON public.attempt_answers FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher'])
    OR EXISTS (
      SELECT 1 FROM public.test_attempts ta
      WHERE ta.id = attempt_id
        AND ta.organization_id = attempt_answers.organization_id
        AND public.is_student_self(ta.organization_id, ta.student_id)
    )
  );

CREATE POLICY "attempt_results_select" ON public.attempt_results FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );

-- Proctoring review telemetry strictly owner/director/admin (NOT management or teacher)
CREATE POLICY "proctoring_events_staff_select" ON public.proctoring_events FOR SELECT
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "proctoring_snapshots_staff_select" ON public.proctoring_snapshots FOR SELECT
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

-- 9.6 Leveling, Scholarships, Remedial, Batches, Attendance, DPPs, Fees & Audit
CREATE POLICY "level_policies_select" ON public.level_policies FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "level_policies_admin" ON public.level_policies FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "student_levels_select" ON public.student_level_assignments FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'teacher', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "student_levels_admin" ON public.student_level_assignments FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "scholarship_policies_select" ON public.scholarship_policies FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "scholarship_policies_admin" ON public.scholarship_policies FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "scholarship_awards_select" ON public.scholarship_awards FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
-- Scholarship approval strictly owner/director/admin (NOT management)
CREATE POLICY "scholarship_awards_admin" ON public.scholarship_awards FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "weak_topics_select" ON public.student_weak_topics FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "remedial_plans_select" ON public.remedial_plans FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "remedial_plans_staff" ON public.remedial_plans FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "batches_select" ON public.batches FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "batches_admin" ON public.batches FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

CREATE POLICY "batch_enrollments_select" ON public.batch_enrollments FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'teacher', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "batch_enrollments_admin" ON public.batch_enrollments FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

CREATE POLICY "attendance_sessions_staff" ON public.attendance_sessions FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "attendance_records_select" ON public.attendance_records FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "attendance_records_staff" ON public.attendance_records FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "dpps_select" ON public.dpps FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "dpps_staff" ON public.dpps FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher']));

CREATE POLICY "dpp_submissions_select" ON public.dpp_submissions FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );

CREATE POLICY "fee_plans_select" ON public.fee_plans FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "fee_plans_admin" ON public.fee_plans FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "fee_invoices_select" ON public.fee_invoices FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "fee_invoices_admin" ON public.fee_invoices FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

CREATE POLICY "fee_payments_select" ON public.fee_payments FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
-- Submissions only enter as pending_verification + unverified
CREATE POLICY "fee_payments_student_parent_insert" ON public.fee_payments
  FOR INSERT WITH CHECK (
    status = 'pending_verification'
    AND provider_code = 'manual'
    AND verified_by IS NULL
    AND verified_at IS NULL
    AND (
      public.is_student_self(organization_id, student_id)
      OR public.is_linked_parent(organization_id, student_id)
      OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management', 'counsellor'])
    )
  );
-- Payment approval/rejection strictly owner/director/admin (NOT management employees)
CREATE POLICY "fee_payments_admin_manage" ON public.fee_payments
  FOR UPDATE USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

CREATE POLICY "notifications_select_own" ON public.notifications FOR SELECT
  USING (
    recipient_user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin'])
  );
CREATE POLICY "notifications_update_own" ON public.notifications FOR UPDATE
  USING (recipient_user_id = auth.uid()) WITH CHECK (recipient_user_id = auth.uid());

CREATE POLICY "audit_logs_select_admin" ON public.audit_logs FOR SELECT
  USING (
    public.is_super_admin()
    OR (organization_id IS NOT NULL AND public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  );

-- ============================================================================
-- SECTION 10: STORAGE BUCKETS & HARDENED STORAGE.OBJECTS RLS POLICIES
-- ============================================================================

-- 4 strictly private buckets + 1 public branding asset bucket
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('proctoring-snapshots', 'proctoring-snapshots', false),
  ('student-documents', 'student-documents', false),
  ('fee-receipts', 'fee-receipts', false),
  ('payment-proofs', 'payment-proofs', false),
  ('branding-assets', 'branding-assets', true)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public;

-- payment-proofs: strictly private; org member upload into own org prefix, owner/director/admin or uploader read
CREATE POLICY "payment_proofs_org_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'payment-proofs'
    AND public.is_org_member(public.storage_path_org_id(name))
  );

CREATE POLICY "payment_proofs_org_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'payment-proofs'
    AND (
      public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'director', 'admin'])
      OR (owner = auth.uid() AND public.is_org_member(public.storage_path_org_id(name)))
    )
  );

-- proctoring-snapshots: strictly private; org member insert, strictly owner/director/admin read
CREATE POLICY "proctoring_snapshots_bucket_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'proctoring-snapshots'
    AND public.is_org_member(public.storage_path_org_id(name))
  );

CREATE POLICY "proctoring_snapshots_bucket_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'proctoring-snapshots'
    AND public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'director', 'admin'])
  );

-- student-documents: strictly private; authorized org staff or own member upload & read
CREATE POLICY "student_documents_bucket_insert" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'student-documents'
    AND (
      public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'director', 'admin', 'management', 'counsellor'])
      OR public.is_org_member(public.storage_path_org_id(name))
    )
  );

CREATE POLICY "student_documents_bucket_select" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'student-documents'
    AND (
      public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'director', 'admin', 'management', 'counsellor'])
      OR (owner = auth.uid() AND public.is_org_member(public.storage_path_org_id(name)))
    )
  );

-- fee-receipts: strictly private, server-generated & signed via service_role only (no client storage.objects policies)

-- branding-assets: public read, write restricted to org owner/director/admin/management in own org folder
CREATE POLICY "branding_assets_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'branding-assets');

CREATE POLICY "branding_assets_admin_write" ON storage.objects
  FOR ALL USING (
    bucket_id = 'branding-assets'
    AND public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'director', 'admin', 'management'])
  )
  WITH CHECK (
    bucket_id = 'branding-assets'
    AND public.has_org_role(public.storage_path_org_id(name), ARRAY['owner', 'director', 'admin', 'management'])
  );

-- ============================================================================
-- SECTION 11: DIAGNOSTICS RPC (SERVICE ROLE ONLY — ZERO PII / ZERO SECRETS)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_schema_diagnostics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_schemas jsonb;
  v_tables jsonb;
  v_views jsonb;
  v_functions jsonb;
  v_migrations jsonb := '[]'::jsonb;
  v_counts jsonb := '{}'::jsonb;
  v_seeded boolean := false;
BEGIN
  SELECT COALESCE(jsonb_agg(nspname ORDER BY nspname), '[]'::jsonb)
  INTO v_schemas
  FROM pg_namespace
  WHERE nspname NOT LIKE 'pg_%'
    AND nspname <> 'information_schema';

  SELECT COALESCE(jsonb_agg(tbl_obj ORDER BY tbl_obj->>'schema', tbl_obj->>'name'), '[]'::jsonb)
  INTO v_tables
  FROM (
    SELECT jsonb_build_object(
      'schema', n.nspname,
      'name', c.relname,
      'rlsEnabled', c.relrowsecurity,
      'rlsForced', c.relforcerowsecurity,
      'estimatedRows', GREATEST(c.reltuples::bigint, 0),
      'hasOrgId', EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = c.oid AND a.attname = 'organization_id' AND NOT a.attisdropped
      ),
      'hasOrgIndex', EXISTS (
        SELECT 1
        FROM pg_index ix
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ix.indkey[0]
        WHERE ix.indrelid = c.oid AND a.attname = 'organization_id'
      ),
      'columns', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'name', a.attname,
            'dataType', format_type(a.atttypid, a.atttypmod),
            'isNullable', NOT a.attnotnull,
            'isPrimaryKey', EXISTS (
              SELECT 1 FROM pg_index pi
              WHERE pi.indrelid = c.oid AND pi.indisprimary AND a.attnum = ANY(pi.indkey)
            )
          )
          ORDER BY a.attnum
        )
        FROM pg_attribute a
        WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
      ), '[]'::jsonb),
      'foreignKeys', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'column', src_att.attname,
            'refSchema', ref_ns.nspname,
            'refTable', ref_cls.relname,
            'refColumn', ref_att.attname
          )
        )
        FROM pg_constraint con
        JOIN pg_attribute src_att ON src_att.attrelid = con.conrelid AND src_att.attnum = con.conkey[1]
        JOIN pg_class ref_cls ON ref_cls.oid = con.confrelid
        JOIN pg_namespace ref_ns ON ref_ns.oid = ref_cls.relnamespace
        JOIN pg_attribute ref_att ON ref_att.attrelid = con.confrelid AND ref_att.attnum = con.confkey[1]
        WHERE con.conrelid = c.oid AND con.contype = 'f'
      ), '[]'::jsonb),
      'indexes', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'name', idx_cls.relname,
            'isUnique', ix.indisunique,
            'isPrimary', ix.indisprimary
          )
          ORDER BY idx_cls.relname
        )
        FROM pg_index ix
        JOIN pg_class idx_cls ON idx_cls.oid = ix.indexrelid
        WHERE ix.indrelid = c.oid
      ), '[]'::jsonb),
      'policies', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'name', pol.polname,
            'command', CASE pol.polcmd
              WHEN 'r' THEN 'SELECT'
              WHEN 'a' THEN 'INSERT'
              WHEN 'w' THEN 'UPDATE'
              WHEN 'd' THEN 'DELETE'
              ELSE 'ALL'
            END,
            'permissive', pol.polpermissive
          )
          ORDER BY pol.polname
        )
        FROM pg_policy pol
        WHERE pol.polrelid = c.oid
      ), '[]'::jsonb)
    ) AS tbl_obj
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p')
      AND n.nspname IN ('public', 'auth', 'storage')
  ) sub;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object('schema', n.nspname, 'name', c.relname)
    ORDER BY n.nspname, c.relname
  ), '[]'::jsonb)
  INTO v_views
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind = 'v'
    AND n.nspname IN ('public', 'storage');

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'schema', n.nspname,
      'name', p.proname,
      'resultType', pg_get_function_result(p.oid)
    )
    ORDER BY p.proname
  ), '[]'::jsonb)
  INTO v_functions
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public';

  -- Reports only real CLI-applied rows if supabase_migrations.schema_migrations exists
  BEGIN
    EXECUTE 'SELECT COALESCE(jsonb_agg(version ORDER BY version), ''[]''::jsonb) FROM supabase_migrations.schema_migrations'
    INTO v_migrations;
  EXCEPTION WHEN OTHERS THEN
    v_migrations := '[]'::jsonb;
  END;

  v_counts := jsonb_build_object(
    'organizations', (SELECT count(*) FROM public.organizations),
    'profiles', (SELECT count(*) FROM public.profiles),
    'students', (SELECT count(*) FROM public.students),
    'guardians', (SELECT count(*) FROM public.guardians),
    'teachers', (SELECT count(*) FROM public.organization_memberships WHERE role = 'teacher'),
    'employees', (SELECT count(*) FROM public.organization_memberships WHERE role IN ('owner', 'director', 'admin', 'management', 'counsellor')),
    'batches', (SELECT count(*) FROM public.batches),
    'tests', (SELECT count(*) FROM public.tests),
    'questions', (SELECT count(*) FROM public.questions),
    'attendanceRecords', (SELECT count(*) FROM public.attendance_records),
    'feeInvoices', (SELECT count(*) FROM public.fee_invoices),
    'paymentClaims', (SELECT count(*) FROM public.fee_payments)
  );

  SELECT EXISTS (SELECT 1 FROM public.organizations WHERE slug = 'demo-academy')
  INTO v_seeded;

  RETURN jsonb_build_object(
    'databaseName', current_database(),
    'serverVersion', version(),
    'schemas', v_schemas,
    'tables', v_tables,
    'views', v_views,
    'functions', v_functions,
    'appliedMigrations', v_migrations,
    'aggregateCounts', v_counts,
    'seedDemoAcademyPresent', v_seeded
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_schema_diagnostics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_schema_diagnostics() TO service_role;

-- ============================================================================
-- SECTION 12: ESSENTIAL SYSTEM CONFIGURATION & HONEST SETUP MANIFEST
-- ============================================================================

INSERT INTO public.saas_plans (code, name, price_monthly_inr, price_yearly_inr, max_students, max_storage_gb, features_json)
VALUES
  ('starter', 'Starter Academy', 1999, 19990, 200, 10, '{"proctoring": false, "custom_domain": false, "dpp_generator": true}'::jsonb),
  ('growth', 'Growth Institute', 4999, 49990, 1000, 50, '{"proctoring": true, "custom_domain": false, "dpp_generator": true}'::jsonb),
  ('pro', 'Enterprise Network', 9999, 99990, 5000, 250, '{"proctoring": true, "custom_domain": true, "dpp_generator": true, "multi_branch": true}'::jsonb)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.platform_settings (key, value_json, description)
VALUES
  (
    'default_features',
    '{"manual_payments": true, "proctoring": true, "white_label": true, "dpp_generator": true}'::jsonb,
    'Global default feature toggles for new institutes'
  ),
  (
    'support_contact',
    '{"email": "support@coachhub.local", "phone": "+910000000000"}'::jsonb,
    'Platform operator support details'
  ),
  (
    'database_setup_manifest',
    jsonb_build_object(
      'setup_method', 'consolidated_one_click_setup',
      'script', 'supabase/ONE_CLICK_SETUP.sql',
      'schema_revision', '20261201_consolidated_0001_to_0008',
      'cli_migrations_tracked', false,
      'applied_via', 'supabase_sql_editor',
      'recorded_at', now()
    ),
    'Truthful record confirming setup via consolidated SQL script rather than individual Supabase CLI migrations'
  )
ON CONFLICT (key) DO UPDATE
SET value_json = EXCLUDED.value_json,
    description = EXCLUDED.description,
    updated_at = now();

COMMIT;

-- ============================================================================
-- SECTION 13: OPTIONAL DEMO / SAMPLE INSTITUTE DATA (SEPARATED FROM PRODUCTION SETUP)
-- ============================================================================
-- Do NOT uncomment on live production unless you want the "Apex Science Academy"
-- sample institute (`demo-academy`), demo courses, faculty, toppers, and notices.
-- For sample data after running this script, execute `supabase/seed.sql` separately.
-- ============================================================================

-- ============================================================================
-- SECTION 14: POST-RUN LIVE CATALOG VERIFICATION (ZERO PII / ZERO SECRETS)
-- ============================================================================

WITH expected_tables(name) AS (
  VALUES
    ('platform_admins'), ('platform_settings'), ('saas_plans'), ('saas_subscriptions'),
    ('organizations'), ('branches'), ('academic_sessions'), ('profiles'),
    ('organization_memberships'), ('organization_branding'), ('institute_payment_settings'),
    ('website_pages'), ('website_page_versions'), ('public_courses'), ('faculty_members'),
    ('students'), ('leads'), ('lead_activities'), ('guardians'), ('student_guardians'),
    ('consent_records'), ('topper_achievements'), ('testimonials'), ('announcements'),
    ('subjects'), ('topics'), ('questions'), ('question_answer_keys'), ('tests'),
    ('test_sections'), ('test_questions'), ('test_attempts'), ('attempt_answers'),
    ('attempt_results'), ('proctoring_events'), ('proctoring_snapshots'),
    ('level_policies'), ('student_level_assignments'), ('scholarship_policies'),
    ('scholarship_awards'), ('student_weak_topics'), ('remedial_plans'), ('batches'),
    ('batch_enrollments'), ('attendance_sessions'), ('attendance_records'), ('dpps'),
    ('dpp_submissions'), ('fee_plans'), ('fee_invoices'), ('fee_payments'),
    ('notifications'), ('audit_logs')
),
actual_public_tables AS (
  SELECT c.relname AS name, c.relrowsecurity AS rls_enabled
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
),
expected_functions(name) AS (
  VALUES
    ('set_updated_at'), ('is_super_admin'), ('is_org_member'), ('has_org_role'),
    ('is_linked_parent'), ('is_student_self'), ('storage_path_org_id'), ('get_schema_diagnostics')
),
expected_buckets(id, expected_public) AS (
  VALUES
    ('proctoring-snapshots', false),
    ('student-documents', false),
    ('fee-receipts', false),
    ('payment-proofs', false),
    ('branding-assets', true)
)
SELECT
  (SELECT count(*) FROM expected_tables) AS expected_tables_count,
  (SELECT count(*) FROM actual_public_tables a JOIN expected_tables e ON e.name = a.name) AS matched_tables_created,
  (SELECT count(*) FROM actual_public_tables a JOIN expected_tables e ON e.name = a.name WHERE a.rls_enabled) AS matched_tables_with_rls,
  (SELECT COALESCE(array_agg(e.name ORDER BY e.name), ARRAY[]::text[]) FROM expected_tables e LEFT JOIN actual_public_tables a ON a.name = e.name WHERE a.name IS NULL) AS missing_tables,
  (SELECT count(*) FROM pg_policy pol JOIN pg_class c ON c.oid = pol.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public') AS public_rls_policies_count,
  (SELECT count(*) FROM pg_policy pol JOIN pg_class c ON c.oid = pol.polrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'storage' AND c.relname = 'objects') AS storage_rls_policies_count,
  (SELECT count(*) FROM expected_functions ef JOIN pg_proc p ON p.proname = ef.name JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'public') AS required_functions_present,
  (SELECT count(*) FROM expected_buckets eb JOIN storage.buckets sb ON sb.id = eb.id AND sb.public = eb.expected_public) AS valid_storage_buckets_present,
  (SELECT count(*) FROM pg_extension WHERE extname = 'pgcrypto') AS pgcrypto_extension_present,
  (SELECT COALESCE(array_agg(nspname ORDER BY nspname), ARRAY[]::text[]) FROM pg_namespace WHERE nspname IN ('public', 'auth', 'storage')) AS required_schemas_present,
  (SELECT (public.get_schema_diagnostics()->>'databaseName') IS NOT NULL) AS diagnostics_rpc_verified;
