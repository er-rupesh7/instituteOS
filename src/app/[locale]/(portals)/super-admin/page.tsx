import { Building2, CreditCard, ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { validateEnvironment } from "@/lib/env";
import { resolveSuperAdminContext } from "@/lib/auth/super-admin";
import { AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  SuperAdminDashboardClient,
  type SuperAdminInstituteRow,
  type SuperAdminSummary,
} from "@/components/modules/SuperAdminDashboardClient";
import { Link } from "@/i18n/navigation";

const SUPER_NAV = [
  { href: "/super-admin", label: "Tenants", icon: <Building2 className="h-4 w-4" /> },
  { href: "/super-admin#plans", label: "SaaS Plans", icon: <CreditCard className="h-4 w-4" /> },
  { href: "/super-admin#audit", label: "Compliance & Audit", icon: <ShieldCheck className="h-4 w-4" /> },
] as const;

async function loadSuperAdminState() {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return { mode: "unconfigured" as const, missingKeys: env.missingKeys };
  }

  try {
    await resolveSuperAdminContext();
  } catch (err) {
    if (err instanceof AuthContextError && err.status === 401) {
      return { mode: "unauthenticated" as const };
    }
    return { mode: "forbidden" as const };
  }

  const admin = createSupabaseAdminClient();
  const [orgsRes, subsRes, membershipsRes, studentsRes, paymentsRes, auditRes] =
    await Promise.all([
      admin
        .from("organizations")
        .select("id, name, slug, status")
        .order("created_at", { ascending: false }),
      admin
        .from("saas_subscriptions")
        .select("organization_id, status, saas_plans(code, name, price_monthly_inr)"),
      admin.from("organization_memberships").select("organization_id, role, status"),
      admin.from("students").select("id, organization_id"),
      admin.from("fee_payments").select("organization_id, amount_inr, status"),
      admin
        .from("audit_logs")
        .select("id, actor_role, action, entity_type, created_at")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  const orgs = orgsRes.data ?? [];
  const subs = subsRes.data ?? [];
  const memberships = membershipsRes.data ?? [];
  const students = studentsRes.data ?? [];
  const payments = paymentsRes.data ?? [];
  const subMap = new Map(subs.map((s) => [s.organization_id, s]));

  const institutes: SuperAdminInstituteRow[] = orgs.map((org) => {
    const orgStudents = students.filter((s) => s.organization_id === org.id);
    const orgMembers = memberships.filter((m) => m.organization_id === org.id);
    const orgPayments = payments.filter((p) => p.organization_id === org.id);
    const verifiedRev = orgPayments
      .filter((p) => p.status === "received" || p.status === "captured")
      .reduce((sum, p) => sum + Number(p.amount_inr), 0);

    return {
      id: org.id,
      name: org.name,
      slug: org.slug,
      status: org.status as "active" | "suspended",
      stats: {
        studentsCount: orgStudents.length,
        teachersCount: orgMembers.filter((m) => m.role === "teacher").length,
        staffCount: orgMembers.filter(
          (m) =>
            m.role === "owner" ||
            m.role === "admin" ||
            m.role === "counsellor",
        ).length,
        parentsCount: orgMembers.filter((m) => m.role === "parent").length,
        verifiedRevenueInr: Math.round(verifiedRev * 100) / 100,
        pendingVerificationCount: orgPayments.filter(
          (p) => p.status === "pending_verification",
        ).length,
      },
      subscription: (() => {
        const rawSub = subMap.get(org.id);
        if (!rawSub) return null;
        const rawPlan = Array.isArray(rawSub.saas_plans)
          ? rawSub.saas_plans[0]
          : rawSub.saas_plans;
        return {
          status: String(rawSub.status),
          saas_plans: rawPlan
            ? { code: String(rawPlan.code), name: String(rawPlan.name) }
            : null,
        };
      })(),
    };
  });

  const summary: SuperAdminSummary = {
    totalInstitutes: institutes.length,
    activeInstitutes: institutes.filter((i) => i.status === "active").length,
    suspendedInstitutes: institutes.filter((i) => i.status === "suspended").length,
    students: students.length,
    teachers: memberships.filter((m) => m.role === "teacher" && m.status === "active").length,
    staff: memberships.filter(
      (m) =>
        (m.role === "owner" || m.role === "admin" || m.role === "counsellor") &&
        m.status === "active",
    ).length,
    parents: memberships.filter((m) => m.role === "parent" && m.status === "active").length,
    monthlyRecurringRevenueInr: subs
      .filter((s) => s.status === "active")
      .reduce((acc, s) => {
        const plan = s.saas_plans as unknown as { price_monthly_inr?: number } | null;
        return acc + Number(plan?.price_monthly_inr ?? 0);
      }, 0),
    totalVerifiedFeeVolumeInr: institutes.reduce(
      (acc, i) => acc + i.stats.verifiedRevenueInr,
      0,
    ),
  };

  return {
    mode: "ready" as const,
    summary,
    institutes,
    auditLogs: auditRes.data ?? [],
  };
}

export default async function SuperAdminPage() {
  const state = await loadSuperAdminState();

  return (
    <PortalShell
      portalTitle="CoachHub Super Admin"
      portalSubtitle="Platform Control Center • Strict Isolation"
      variant="sidebar"
      tone="super-admin"
      navItems={SUPER_NAV}
    >
      {state.mode !== "ready" ? (
        <Card>
          <CardHeader>
            <CardTitle>Platform Super Admin Control Center</CardTitle>
            <CardDescription>
              {state.mode === "unconfigured"
                ? `Supabase is not configured yet (missing: ${state.missingKeys.join(", ")}). Add credentials in .env.local and add your user_id to platform_admins to access platform controls.`
                : state.mode === "unauthenticated"
                  ? "Sign in with a verified Platform Super Admin account."
                  : "Access denied: Institute administrators cannot access platform-wide Super Admin controls."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link
              href="/login/staff"
              className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Sign In
            </Link>
            <Link
              href="/admin"
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Go to Institute Admin
            </Link>
          </CardContent>
        </Card>
      ) : (
        <SuperAdminDashboardClient
          summary={state.summary}
          initialInstitutes={state.institutes}
          auditLogs={state.auditLogs}
        />
      )}
    </PortalShell>
  );
}
