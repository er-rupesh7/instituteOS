-- CoachHub Migration 0001: Core Multi-Tenancy, SaaS Billing, Profiles, RBAC & Private Storage

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Shared updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- GROUP A: PLATFORM & SAAS BILLING
-- ============================================================================

CREATE TABLE public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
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
-- GROUP B: ORGANIZATIONS, BRANCHES, PROFILES & MEMBERSHIPS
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

CREATE TABLE public.organization_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL,
  role text NOT NULL CHECK (role IN ('owner', 'admin', 'teacher', 'counsellor', 'student', 'parent')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id, role)
);

CREATE INDEX idx_org_memberships_org_user ON public.organization_memberships(organization_id, user_id);
CREATE INDEX idx_org_memberships_user ON public.organization_memberships(user_id);

-- ============================================================================
-- RLS HELPER FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.platform_admins
    WHERE user_id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_org_member(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1 FROM public.organization_memberships
    WHERE organization_id = p_org_id
      AND user_id = auth.uid()
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.has_org_role(p_org_id uuid, p_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1 FROM public.organization_memberships
    WHERE organization_id = p_org_id
      AND user_id = auth.uid()
      AND status = 'active'
      AND role = ANY(p_roles)
  );
$$;

-- ============================================================================
-- RLS POLICIES (GROUP A & B)
-- ============================================================================

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saas_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_memberships ENABLE ROW LEVEL SECURITY;

-- platform_admins: self or super_admin
CREATE POLICY "platform_admins_select" ON public.platform_admins
  FOR SELECT USING (user_id = auth.uid() OR public.is_super_admin());

-- saas_plans: publicly readable active plans, super_admin manages
CREATE POLICY "saas_plans_select" ON public.saas_plans
  FOR SELECT USING (is_active = true OR public.is_super_admin());
CREATE POLICY "saas_plans_admin_all" ON public.saas_plans
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- saas_subscriptions: org owner/admin or super_admin
CREATE POLICY "saas_subscriptions_select" ON public.saas_subscriptions
  FOR SELECT USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']));
CREATE POLICY "saas_subscriptions_admin_write" ON public.saas_subscriptions
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- organizations: active org public summary or member; owner/super_admin update
CREATE POLICY "organizations_select" ON public.organizations
  FOR SELECT USING (status = 'active' OR public.is_org_member(id));
CREATE POLICY "organizations_update" ON public.organizations
  FOR UPDATE USING (public.has_org_role(id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(id, ARRAY['owner', 'admin']));
CREATE POLICY "organizations_insert" ON public.organizations
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- branches
CREATE POLICY "branches_select" ON public.branches
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "branches_write" ON public.branches
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- academic_sessions
CREATE POLICY "academic_sessions_select" ON public.academic_sessions
  FOR SELECT USING (public.is_org_member(organization_id));
CREATE POLICY "academic_sessions_write" ON public.academic_sessions
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- profiles: self or shared org staff
CREATE POLICY "profiles_select_self_or_staff" ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1
      FROM public.organization_memberships m_self
      JOIN public.organization_memberships m_target ON m_self.organization_id = m_target.organization_id
      WHERE m_self.user_id = auth.uid()
        AND m_self.status = 'active'
        AND m_self.role IN ('owner', 'admin', 'teacher', 'counsellor')
        AND m_target.user_id = profiles.id
    )
  );
CREATE POLICY "profiles_upsert_self" ON public.profiles
  FOR INSERT WITH CHECK (id = auth.uid());
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- organization_memberships
CREATE POLICY "memberships_select" ON public.organization_memberships
  FOR SELECT USING (
    user_id = auth.uid()
    OR public.has_org_role(organization_id, ARRAY['owner', 'admin', 'teacher', 'counsellor'])
  );
CREATE POLICY "memberships_manage" ON public.organization_memberships
  FOR ALL USING (public.has_org_role(organization_id, ARRAY['owner', 'admin']))
  WITH CHECK (public.has_org_role(organization_id, ARRAY['owner', 'admin']));

-- ============================================================================
-- PRIVATE STORAGE BUCKETS
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('proctoring-snapshots', 'proctoring-snapshots', false),
  ('student-documents', 'student-documents', false),
  ('fee-receipts', 'fee-receipts', false)
ON CONFLICT (id) DO NOTHING;

-- Seed default SaaS plans
INSERT INTO public.saas_plans (code, name, price_monthly_inr, price_yearly_inr, max_students, max_storage_gb, features_json)
VALUES
  ('starter', 'Starter Academy', 1999, 19990, 200, 10, '{"proctoring": false, "custom_domain": false, "dpp_generator": true}'::jsonb),
  ('growth', 'Growth Institute', 4999, 49990, 1000, 50, '{"proctoring": true, "custom_domain": false, "dpp_generator": true}'::jsonb),
  ('pro', 'Enterprise Network', 9999, 99990, 5000, 250, '{"proctoring": true, "custom_domain": true, "dpp_generator": true, "multi_branch": true}'::jsonb)
ON CONFLICT (code) DO NOTHING;
