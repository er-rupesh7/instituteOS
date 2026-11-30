import {
  Award,
  BookOpen,
  CreditCard,
  LayoutDashboard,
  ShieldAlert,
  Users,
} from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { isSupabaseConfigured } from "@/lib/supabase/browser";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Link } from "@/i18n/navigation";

const ADMIN_NAV = [
  { href: "/admin", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/teacher", label: "Tests & Questions", icon: <BookOpen className="h-4 w-4" /> },
  { href: "/admin#crm", label: "Leads CRM", icon: <Users className="h-4 w-4" /> },
  { href: "/admin#proctoring", label: "Proctoring Review", icon: <ShieldAlert className="h-4 w-4" /> },
  { href: "/admin#scholarships", label: "Scholarships", icon: <Award className="h-4 w-4" /> },
  { href: "/admin#fees", label: "Fees & Invoices", icon: <CreditCard className="h-4 w-4" /> },
] as const;

async function getAdminOverview() {
  if (!isSupabaseConfigured()) {
    return { mode: "unconfigured" as const };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { mode: "unauthenticated" as const };
  }

  const admin = createSupabaseAdminClient();
  const { data: membership } = await admin
    .from("organization_memberships")
    .select("organization_id, role, organizations(name, slug)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .in("role", ["owner", "admin", "counsellor"])
    .limit(1)
    .maybeSingle();

  if (!membership) {
    return { mode: "unauthorized" as const };
  }

  const orgId = membership.organization_id;
  const orgInfo = membership.organizations as unknown as {
    name: string;
    slug: string;
  } | null;

  const [leadsRes, reviewRes, awardsRes, batchesRes] = await Promise.all([
    admin
      .from("leads")
      .select("id, full_name, phone, target_exam, stage, created_at")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(10),
    admin
      .from("test_attempts")
      .select("id, test_id, student_id, proctoring_status, integrity_risk_score")
      .eq("organization_id", orgId)
      .eq("proctoring_status", "pending_review")
      .limit(10),
    admin
      .from("scholarship_awards")
      .select("id, student_id, recommended_percent, policy_version, status")
      .eq("organization_id", orgId)
      .eq("status", "pending_approval")
      .limit(10),
    admin
      .from("batches")
      .select("id, name, course_name, target_level, capacity")
      .eq("organization_id", orgId)
      .limit(10),
  ]);

  return {
    mode: "ready" as const,
    orgName: orgInfo?.name ?? "Institute",
    orgSlug: orgInfo?.slug ?? "",
    role: membership.role,
    leads: leadsRes.data ?? [],
    pendingReviews: reviewRes.data ?? [],
    pendingAwards: awardsRes.data ?? [],
    batches: batchesRes.data ?? [],
  };
}

export default async function AdminDashboardPage() {
  const state = await getAdminOverview();

  return (
    <PortalShell
      portalTitle={
        state.mode === "ready" ? state.orgName : "CoachHub Admin"
      }
      portalSubtitle={
        state.mode === "ready" ? `Role: ${state.role}` : "Organization Operations"
      }
      variant="sidebar"
      navItems={ADMIN_NAV}
    >
      {state.mode !== "ready" ? (
        <Card>
          <CardHeader>
            <CardTitle>Admin Workspace Access</CardTitle>
            <CardDescription>
              {state.mode === "unconfigured"
                ? "Connect Supabase in .env.local and run migrations in supabase/migrations/ to activate live institute data."
                : state.mode === "unauthenticated"
                  ? "Sign in with your institute staff credentials to access CRM, proctoring review, scholarships, batches, and fees."
                  : "Your account does not have an active owner, admin, or counsellor membership."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Link
              href="/login/staff"
              className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Staff Sign In
            </Link>
            <Link
              href="/onboarding"
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Create Institute Workspace
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader>
                <CardDescription>Recent Leads</CardDescription>
                <CardTitle className="text-2xl">{state.leads.length}</CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Proctoring Queue</CardDescription>
                <CardTitle className="text-2xl">
                  {state.pendingReviews.length}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Scholarship Approvals</CardDescription>
                <CardTitle className="text-2xl">
                  {state.pendingAwards.length}
                </CardTitle>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <CardDescription>Active Batches</CardDescription>
                <CardTitle className="text-2xl">{state.batches.length}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <section id="crm">
            <Card>
              <CardHeader>
                <CardTitle>Recent Admission Leads</CardTitle>
                <CardDescription>
                  Microsite enquiries from /{state.orgSlug}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {state.leads.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    No enquiries recorded yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 text-xs text-slate-500">
                        <tr>
                          <th className="py-2 pr-4">Name</th>
                          <th className="py-2 pr-4">Phone</th>
                          <th className="py-2 pr-4">Exam</th>
                          <th className="py-2">Stage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {state.leads.map((lead) => (
                          <tr key={lead.id}>
                            <td className="py-2.5 pr-4 font-medium">
                              {lead.full_name}
                            </td>
                            <td className="py-2.5 pr-4 text-slate-600">
                              {lead.phone}
                            </td>
                            <td className="py-2.5 pr-4 text-slate-600">
                              {lead.target_exam}
                            </td>
                            <td className="py-2.5">
                              <Badge>{lead.stage}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>
        </div>
      )}
    </PortalShell>
  );
}
