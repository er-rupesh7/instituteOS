-- CoachHub Migration 0003: Question Bank, Answer Key Isolation, Tests, Attempts & Proctoring

-- ============================================================================
-- GROUP D: QUESTION BANK, TESTS, ATTEMPTS & PROCTORING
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
-- RLS POLICIES (GROUP D)
-- ============================================================================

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

-- subjects & topics: org members can read, staff manage
CREATE POLICY "subjects_select" ON public.subjects FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "subjects_staff" ON public.subjects FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

CREATE POLICY "topics_select" ON public.topics FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "topics_staff" ON public.topics FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

-- questions: staff manage; students only read via server API or active published test context
CREATE POLICY "questions_staff_all" ON public.questions FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

-- CRITICAL: question_answer_keys strictly staff-only! Students and parents NEVER have access.
CREATE POLICY "question_answer_keys_staff_only" ON public.question_answer_keys FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

-- tests, sections, test_questions
CREATE POLICY "tests_select" ON public.tests FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher', 'counsellor'])
    OR (status = 'published' AND public.is_org_member(organization_id))
  );
CREATE POLICY "tests_staff_write" ON public.tests FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

CREATE POLICY "test_sections_select" ON public.test_sections FOR SELECT
  USING (public.is_org_member(organization_id));
CREATE POLICY "test_sections_staff_write" ON public.test_sections FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

CREATE POLICY "test_questions_staff" ON public.test_questions FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher']));

-- test_attempts: staff read/update; student reads own; mutations via server API
CREATE POLICY "test_attempts_select" ON public.test_attempts FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );
CREATE POLICY "test_attempts_staff_write" ON public.test_attempts FOR ALL
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- attempt_answers
CREATE POLICY "attempt_answers_select" ON public.attempt_answers FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher'])
    OR EXISTS (
      SELECT 1 FROM public.test_attempts ta
      WHERE ta.id = attempt_id
        AND ta.organization_id = attempt_answers.organization_id
        AND public.is_student_self(ta.organization_id, ta.student_id)
    )
  );

-- attempt_results
CREATE POLICY "attempt_results_select" ON public.attempt_results FOR SELECT
  USING (
    public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher', 'counsellor'])
    OR public.is_student_self(organization_id, student_id)
    OR public.is_linked_parent(organization_id, student_id)
  );

-- proctoring_events & snapshots: staff read/review; students cannot tamper/delete
CREATE POLICY "proctoring_events_staff_select" ON public.proctoring_events FOR SELECT
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

CREATE POLICY "proctoring_snapshots_staff_select" ON public.proctoring_snapshots FOR SELECT
  USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']));
