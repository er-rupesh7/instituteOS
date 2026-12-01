-- CoachHub / InstituteOS Migration 0006:
-- Institute Public Website CMS, Versioned Page Builder, Lead Enquiry Expansion & RLS Hardening

-- ============================================================================
-- 1. ROLE & RLS HARDENING
-- ============================================================================

-- Add director and management roles to organization_memberships
ALTER TABLE public.organization_memberships
  DROP CONSTRAINT IF EXISTS organization_memberships_role_check;

ALTER TABLE public.organization_memberships
  ADD CONSTRAINT organization_memberships_role_check
  CHECK (role IN ('owner', 'director', 'admin', 'management', 'teacher', 'counsellor', 'student', 'parent'));

-- Tighten organizations_insert so only platform super_admin (or server service role) can create organizations
DROP POLICY IF EXISTS "organizations_insert" ON public.organizations;
CREATE POLICY "organizations_insert" ON public.organizations
  FOR INSERT WITH CHECK (public.is_super_admin());

-- Allow result_publication consent type in consent_records
ALTER TABLE public.consent_records
  DROP CONSTRAINT IF EXISTS consent_records_consent_type_check;

ALTER TABLE public.consent_records
  ADD CONSTRAINT consent_records_consent_type_check
  CHECK (consent_type IN ('camera_proctoring', 'data_processing', 'terms', 'result_publication'));

-- Add footer_text to organization_branding
ALTER TABLE public.organization_branding
  ADD COLUMN IF NOT EXISTS footer_text text NOT NULL DEFAULT 'All rights reserved.';

-- Update org_branding_admin_write to allow director alongside owner/admin
DROP POLICY IF EXISTS "org_branding_admin_write" ON public.organization_branding;
CREATE POLICY "org_branding_admin_write" ON public.organization_branding
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin']));

-- ============================================================================
-- 2. VERSIONED WEBSITE PAGE BUILDER
-- ============================================================================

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

ALTER TABLE public.website_page_versions ENABLE ROW LEVEL SECURITY;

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

-- ============================================================================
-- 3. STRUCTURED PUBLIC INSTITUTE CMS TABLES
-- ============================================================================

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

CREATE INDEX idx_public_courses_org_pub ON public.public_courses(organization_id, is_published, display_order);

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

CREATE INDEX idx_faculty_members_org_pub ON public.faculty_members(organization_id, is_published, display_order);

CREATE TRIGGER trg_faculty_members_updated_at
BEFORE UPDATE ON public.faculty_members
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Topper achievements enforce explicit publication permission before publishing!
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

CREATE INDEX idx_topper_achievements_org_pub ON public.topper_achievements(organization_id, is_published, display_order);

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

-- Enable RLS on all structured CMS tables
ALTER TABLE public.public_courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faculty_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.topper_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

-- Public courses
CREATE POLICY "public_courses_select" ON public.public_courses
  FOR SELECT USING (
    (is_published = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "public_courses_write" ON public.public_courses
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

-- Faculty members
CREATE POLICY "faculty_members_select" ON public.faculty_members
  FOR SELECT USING (
    (is_published = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "faculty_members_write" ON public.faculty_members
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

-- Topper achievements (extra consent check in SELECT policy)
CREATE POLICY "topper_achievements_select" ON public.topper_achievements
  FOR SELECT USING (
    (is_published = true AND publication_consent_granted = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "topper_achievements_write" ON public.topper_achievements
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

-- Testimonials
CREATE POLICY "testimonials_select" ON public.testimonials
  FOR SELECT USING (
    (is_published = true AND publication_consent_granted = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "testimonials_write" ON public.testimonials
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

-- Announcements
CREATE POLICY "announcements_select" ON public.announcements
  FOR SELECT USING (
    (is_published = true AND EXISTS (SELECT 1 FROM public.organizations o WHERE o.id = organization_id AND o.status = 'active'))
    OR public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management'])
  );
CREATE POLICY "announcements_write" ON public.announcements
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'director', 'admin', 'management']));

-- ============================================================================
-- 4. ADMISSION ENQUIRY LEAD FIELDS EXPANSION
-- ============================================================================

ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS guardian_name text,
  ADD COLUMN IF NOT EXISTS guardian_phone text,
  ADD COLUMN IF NOT EXISTS interested_course text,
  ADD COLUMN IF NOT EXISTS tracking_code text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_org_tracking_code
  ON public.leads(organization_id, tracking_code)
  WHERE tracking_code IS NOT NULL;
