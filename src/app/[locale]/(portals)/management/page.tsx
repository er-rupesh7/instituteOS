import {
  LayoutDashboard,
  Megaphone,
  Receipt,
  UserPlus,
  Users,
} from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { validateEnvironment } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Link } from "@/i18n/navigation";

const MANAGEMENT_NAV = [
  { href: "/management", label: "Desk Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/management#enquiries", label: "Enquiries CRM", icon: <Users className="h-4 w-4" /> },
  { href: "/management#admissions", label: "Admissions", icon: <UserPlus className="h-4 w-4" /> },
  { href: "/management#fees", label: "Fee Desk", icon: <Receipt className="h-4 w-4" /> },
  { href: "/admin/website", label: "Website & Notices", icon: <Megaphone className="h-4 w-4" /> },
] as const;

async function getManagementOverview() {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return { mode: "unconfigured" as const, missingKeys: env.missingKeys };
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
    .select("organization_id, role, organizations(name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .in("role", ["owner", "director", "admin", "management", "counsellor"])
    .limit(1)
    .maybeSingle();

  if (!membership) {
    return { mode: "unauthorized" as const };
  }

  const orgId = membership.organization_id;
  const [leadsRes, studentsRes, pendingPayRes] = await Promise.all([
    admin
      .from("leads")
      .select(
        "id, full_name, guardian_name, phone, interested_course, stage, tracking_code, created_at",
      )
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("students")
      .select("id, full_name, admission_no, status")
      .eq("organization_id", orgId)
      .limit(20),
    admin
      .from("fee_payments")
      .select("id, amount_inr, status")
      .eq("organization_id", orgId)
      .eq("status", "pending_verification"),
  ]);

  const orgName =
    (membership.organizations as unknown as { name?: string } | null)?.name ??
    "Institute Management";

  return {
    mode: "ready" as const,
    orgName,
    role: membership.role,
    leads: leadsRes.data ?? [],
    studentsCount: (studentsRes.data ?? []).length,
    pendingPaymentsCount: (pendingPayRes.data ?? []).length,
  };
}

export default async function ManagementPortalPage() {
  const state = await getManagementOverview();

  return (
    <PortalShell
      portalTitle={state.mode === "ready" ? state.orgName : "Management Portal"}
      portalSubtitle={
        state.mode === "ready"
          ? `Employee Desk (${state.role})`
          : "Counselling • Admissions • Fee Desk"
      }
      variant="sidebar"
      navItems={MANAGEMENT_NAV}
    >
      {state.mode !== "ready" ? (
        <Card>
          <CardHeader>
            <CardTitle>Management Employee Portal</CardTitle>
            <CardDescription>
              {state.mode === "unconfigured"
                ? `Supabase is not configured yet (missing: ${state.missingKeys.join(", ")}). Follow docs/SUPABASE_SETUP.md to connect your institute database.`
                : state.mode === "unauthenticated"
                  ? "Sign in with your institute management or counsellor account."
                  : "Your account does not have an active management, counsellor, or admin membership."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/login/staff"
              className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Management Sign In
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader>
                <CardDescription>Active Enquiries</CardDescription>
                <CardTitle className="text-2xl">{state.leads.length}</CardTitle>
              </CardHeader>
            </Card>
            <Card id="admissions">
              <CardHeader>
                <CardDescription>Registered Students</CardDescription>
                <CardTitle className="text-2xl">{state.studentsCount}</CardTitle>
              </CardHeader>
            </Card>
            <Card id="fees">
              <CardHeader>
                <CardDescription>Pending Fee Verifications</CardDescription>
                <CardTitle className="text-2xl">
                  {state.pendingPaymentsCount}
                </CardTitle>
              </CardHeader>
            </Card>
          </div>

          <Card id="enquiries">
            <CardHeader>
              <CardTitle>Admission Enquiry Pipeline</CardTitle>
            </CardHeader>
            <CardContent>
              {state.leads.length === 0 ? (
                <p className="text-sm text-slate-500">No enquiries yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Ref</th>
                        <th className="py-2 pr-4">Student</th>
                        <th className="py-2 pr-4">Guardian</th>
                        <th className="py-2 pr-4">Course</th>
                        <th className="py-2">Stage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {state.leads.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2 pr-4 font-mono text-xs">
                            {l.tracking_code ?? "—"}
                          </td>
                          <td className="py-2 pr-4 font-medium">{l.full_name}</td>
                          <td className="py-2 pr-4 text-slate-600">
                            {l.guardian_name ?? "—"}
                          </td>
                          <td className="py-2 pr-4 text-slate-600">
                            {l.interested_course ?? "—"}
                          </td>
                          <td className="py-2">
                            <Badge>{l.stage}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </PortalShell>
  );
}
