-- CoachHub Migration 0002: Public Microsite, Leads CRM, Students, Guardians & Consent

-- ============================================================================
-- GROUP C: MICROSITE, LEADS, STUDENTS, GUARDIANS & CONSENT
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
  target_exam text,
  current_class text,
  source text NOT NULL DEFAULT 'website',
  stage text NOT NULL DEFAULT 'new' CHECK (stage IN ('new', 'contacted', 'test_scheduled', 'test_taken', 'offered', 'enrolled', 'lost')),
  assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes text,
  converted_student_id uuid REFERENCES public.students(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_leads_org_stage ON public.leads(organization_id, stage);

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
  consent_type text NOT NULL CHECK (consent_type IN ('camera_proctoring', 'data_processing', 'terms')),
  policy_version text NOT NULL,
  status text NOT NULL DEFAULT 'granted' CHECK (status IN ('granted', 'revoked')),
  verification_method text NOT NULL CHECK (verification_method IN ('otp', 'checkbox_signed')),
  ip_address text,
  user_agent text,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE INDEX idx_consent_records_student ON public.consent_records(organization_id, student_id, consent_type);

-- Helper: check if auth.uid() is a linked guardian of a student in an org
CREATE OR REPLACE FUNCTION public.is_linked_parent(p_org_id uuid, p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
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

-- Helper: check if auth.uid() is the student themselves
CREATE OR REPLACE FUNCTION public.is_student_self(p_org_id uuid, p_student_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.students s
    WHERE s.id = p_student_id
      AND s.organization_id = p_org_id
      AND s.user_id = auth.uid()
  );
$$;

-- ============================================================================
-- RLS POLICIES (GROUP C)
-- ============================================================================

ALTER TABLE public.website_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_guardians ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;

-- website_pages: published pages public, staff manage all
CREATE POLICY "website_pages_select" ON public.website_pages
  FOR SELECT USING (is_published = true OR public.has_org_role(organization_id, ARRAY['owner', 'admin']));
CREATE POLICY "website_pages_write" ON public.website_pages
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- leads & lead_activities: staff only (public enquiry API writes via validated server route)
CREATE POLICY "leads_staff_all" ON public.leads
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']));

CREATE POLICY "lead_activities_staff_all" ON public.lead_activities
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']));

-- students: staff, student self, or linked guardian
CREATE POLICY "students_select" ON public.students
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher', 'counsellor'])
    OR user_id = auth.uid()
    OR public.is_linked_parent(organization_id, id)
  );
CREATE POLICY "students_staff_write" ON public.students
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']));

-- guardians
CREATE POLICY "guardians_select" ON public.guardians
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor'])
    OR user_id = auth.uid()
  );
CREATE POLICY "guardians_staff_write" ON public.guardians
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']));

-- student_guardians
CREATE POLICY "student_guardians_select" ON public.student_guardians
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "student_guardians_staff_write" ON public.student_guardians
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor']));

-- consent_records
CREATE POLICY "consent_records_select" ON public.consent_records
  FOR SELECT USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "consent_records_insert_guardian_or_staff" ON public.consent_records
  FOR INSERT WITH CHECK (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor'])
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "consent_records_update_guardian_or_staff" ON public.consent_records
  FOR UPDATE USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin'])
    OR public.is_linked_parent(organization_id, student_id)
  )
  WITH CHECK (
    public.has_org_role(organization_id, ARRAY['owner', 'admin'])
    OR public.is_linked_parent(organization_id, student_id)
  );
