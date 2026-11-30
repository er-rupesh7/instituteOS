-- CoachHub Migration 0004: Leveling, Scholarships, Remedial, Batches, Attendance, DPPs, Fees, Notifications & Audit

-- ============================================================================
-- GROUP E: LEVELING, SCHOLARSHIPS & REMEDIAL SUPPORT
-- ============================================================================

CREATE TABLE public.level_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  version_number integer NOT NULL DEFAULT 1,
  bands_json jsonb NOT NULL, -- [{"level":"A+","min_percent":90},{"level":"A","min_percent":75},...]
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
  slabs_json jsonb NOT NULL, -- [{"min_percent":95,"discount_percent":75,"label":"Merit Gold"},...]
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

-- ============================================================================
-- GROUP F: BATCHES, ATTENDANCE, DPPS, FEES, NOTIFICATIONS & AUDIT
-- ============================================================================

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
  fee_plan_id uuid REFERENCES public.fee_plans(id) ON DELETE SET NULL,
  scholarship_award_id uuid REFERENCES public.scholarship_awards(id) ON DELETE SET NULL,
  gross_amount_inr numeric(10,2) NOT NULL CHECK (gross_amount_inr >= 0),
  discount_amount_inr numeric(10,2) NOT NULL DEFAULT 0 CHECK (discount_amount_inr >= 0),
  net_amount_inr numeric(10,2) NOT NULL CHECK (net_amount_inr >= 0),
  paid_amount_inr numeric(10,2) NOT NULL DEFAULT 0 CHECK (paid_amount_inr >= 0),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'overdue', 'waived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fee_invoices_org_student ON public.fee_invoices(organization_id, student_id);

CREATE TABLE public.fee_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES public.fee_invoices(id) ON DELETE RESTRICT,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  amount_inr numeric(10,2) NOT NULL CHECK (amount_inr > 0),
  payment_method text NOT NULL CHECK (payment_method IN ('razorpay', 'upi', 'cash', 'bank_transfer')),
  gateway_payment_id text,
  gateway_event_id text UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'captured', 'failed', 'refunded')),
  verified_at timestamptz,
  receipt_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_fee_payments_org_invoice ON public.fee_payments(organization_id, invoice_id);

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
-- RLS POLICIES (GROUP E & F)
-- ============================================================================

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

-- Level & Scholarship policies
CREATE POLICY "level_policies_select" ON public.level_policies FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "level_policies_admin" ON public.level_policies FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

CREATE POLICY "student_levels_select" ON public.student_level_assignments FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "student_levels_admin" ON public.student_level_assignments FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

CREATE POLICY "scholarship_policies_select" ON public.scholarship_policies FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "scholarship_policies_admin" ON public.scholarship_policies FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

CREATE POLICY "scholarship_awards_select" ON public.scholarship_awards FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "scholarship_awards_admin" ON public.scholarship_awards FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- Weak topics & remedial plans
CREATE POLICY "weak_topics_select" ON public.student_weak_topics FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "remedial_plans_select" ON public.remedial_plans FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "remedial_plans_staff" ON public.remedial_plans FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

-- Batches & enrollments
CREATE POLICY "batches_select" ON public.batches FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "batches_admin" ON public.batches FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

CREATE POLICY "batch_enrollments_select" ON public.batch_enrollments FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "batch_enrollments_admin" ON public.batch_enrollments FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- Attendance
CREATE POLICY "attendance_sessions_staff" ON public.attendance_sessions FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

CREATE POLICY "attendance_records_select" ON public.attendance_records FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "attendance_records_staff" ON public.attendance_records FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

-- DPPs
CREATE POLICY "dpps_select" ON public.dpps FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "dpps_staff" ON public.dpps FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

CREATE POLICY "dpp_submissions_select" ON public.dpp_submissions FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );

-- Fees & payments
CREATE POLICY "fee_plans_select" ON public.fee_plans FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "fee_plans_admin" ON public.fee_plans FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

CREATE POLICY "fee_invoices_select" ON public.fee_invoices FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "fee_invoices_admin" ON public.fee_invoices FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

CREATE POLICY "fee_payments_select" ON public.fee_payments FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );

-- Notifications: recipient or org admin
CREATE POLICY "notifications_select_own" ON public.notifications FOR SELECT
  USING (recipient_user_id = auth.uid() OR public.has_org_role(organization_id, ARRAY['owner', 'admin']));
CREATE POLICY "notifications_update_own" ON public.notifications FOR UPDATE
  USING (recipient_user_id = auth.uid()) WITH CHECK (recipient_user_id = auth.uid());

-- Audit logs: read-only for owner/admin/super_admin (written via service role)
CREATE POLICY "audit_logs_select_admin" ON public.audit_logs FOR SELECT
  USING (public.is_super_admin() OR (organization_id IS NOT NULL AND public.has_org_role(organization_id, ARRAY['owner', 'admin'])));
