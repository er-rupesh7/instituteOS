import {
  Award,
  BookOpen,
  CreditCard,
  Globe,
  LayoutDashboard,
  ShieldAlert,
  Users,
} from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { validateEnvironment } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  loadDeploymentBrandingConfig,
  mapDbBrandingToOverride,
  mergeBrandingConfig,
  type DbOrgBrandingRow,
} from "@/lib/branding/resolver";
import {
  AdminOperationsClient,
  type AdminPendingPayment,
  type AdminStudentItem,
} from "@/components/modules/AdminOperationsClient";
import { Link } from "@/i18n/navigation";

const ADMIN_NAV = [
  { href: "/admin", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/admin/website", label: "Website Builder", icon: <Globe className="h-4 w-4" /> },
  { href: "/management", label: "Management Desk", icon: <Users className="h-4 w-4" /> },
  { href: "/teacher", label: "Tests & Questions", icon: <BookOpen className="h-4 w-4" /> },
  { href: "/admin#operations", label: "Payments & Branding", icon: <CreditCard className="h-4 w-4" /> },
  { href: "/admin#proctoring", label: "Proctoring Review", icon: <ShieldAlert className="h-4 w-4" /> },
  { href: "/admin#scholarships", label: "Scholarships", icon: <Award className="h-4 w-4" /> },
] as const;

async function getAdminOverview() {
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
    .select("organization_id, role, organizations(name, slug)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .in("role", ["owner", "director", "admin", "counsellor"])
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

  const deployment = loadDeploymentBrandingConfig();

  const [leadsRes, reviewRes, awardsRes, batchesRes, paymentsRes, studentsRes, brandingRes, paySettingsRes] =
    await Promise.all([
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
      admin
        .from("fee_payments")
        .select(
          "id, invoice_id, amount_inr, payment_method, utr_reference, payment_date, proof_storage_path, status, students(full_name, admission_no)",
        )
        .eq("organization_id", orgId)
        .order("submitted_at", { ascending: false })
        .limit(25),
      admin
        .from("students")
        .select("id, full_name, admission_no, phone, target_exam, status")
        .eq("organization_id", orgId)
        .order("created_at", { ascending: false })
        .limit(50),
      admin
        .from("organization_branding")
        .select("*")
        .eq("organization_id", orgId)
        .maybeSingle(),
      admin
        .from("institute_payment_settings")
        .select("*")
        .eq("organization_id", orgId)
        .maybeSingle(),
    ]);

  const effectiveBranding = brandingRes.data
    ? mergeBrandingConfig(
        deployment,
        mapDbBrandingToOverride(brandingRes.data as unknown as DbOrgBrandingRow),
      )
    : deployment;

  return {
    mode: "ready" as const,
    orgName: effectiveBranding.instituteName || orgInfo?.name || "Institute",
    orgSlug: orgInfo?.slug ?? "",
    role: membership.role,
    leads: leadsRes.data ?? [],
    pendingReviews: reviewRes.data ?? [],
    pendingAwards: awardsRes.data ?? [],
    batches: batchesRes.data ?? [],
    payments: (paymentsRes.data ?? []) as unknown as AdminPendingPayment[],
    students: (studentsRes.data ?? []) as AdminStudentItem[],
    branding: effectiveBranding,
    paymentSettings: paySettingsRes.data ?? null,
  };
}

export default async function AdminDashboardPage() {
  const state = await getAdminOverview();

  return (
    <PortalShell
      portalTitle={state.mode === "ready" ? state.orgName : "CoachHub Admin"}
      portalSubtitle={
        state.mode === "ready" ? `Role: ${state.role}` : "Organization Operations"
      }
      variant="sidebar"
      tone="admin"
      navItems={ADMIN_NAV}
    >
      {state.mode !== "ready" ? (
        <Card>
          <CardHeader>
            <CardTitle>Admin Workspace Access</CardTitle>
            <CardDescription>
              {state.mode === "unconfigured"
                ? `Supabase is not configured yet (missing: ${state.missingKeys.join(", ")}). Follow docs/SUPABASE_SETUP.md to connect your project.`
                : state.mode === "unauthenticated"
                  ? "Sign in with your institute staff credentials to access CRM, manual payment verification, branding, batches, and scholarships."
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
                <CardDescription>Pending Payment Verifications</CardDescription>
                <CardTitle className="text-2xl">
                  {
                    state.payments.filter(
                      (p) => p.status === "pending_verification",
                    ).length
                  }
                </CardTitle>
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
                <CardDescription>Admitted Students</CardDescription>
                <CardTitle className="text-2xl">{state.students.length}</CardTitle>
              </CardHeader>
            </Card>
          </div>

          <section id="operations">
            <AdminOperationsClient
              initialPayments={state.payments}
              initialStudents={state.students}
              initialBranding={state.branding}
              initialPaymentSettings={state.paymentSettings}
            />
          </section>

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

          <div className="grid gap-6 lg:grid-cols-2">
            <section id="proctoring">
              <Card>
                <CardHeader>
                  <CardTitle>Proctoring Review Queue</CardTitle>
                  <CardDescription>
                    Flagged admission test attempts awaiting director or invigilator review.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {state.pendingReviews.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                      No flagged test attempts currently pending proctoring review.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs text-slate-500">
                          <tr>
                            <th className="py-2 pr-4">Attempt ID</th>
                            <th className="py-2 pr-4">Risk Score</th>
                            <th className="py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {state.pendingReviews.map((review) => (
                            <tr key={review.id}>
                              <td className="py-2.5 pr-4 font-mono text-xs text-slate-700">
                                {review.id.slice(0, 8)}...
                              </td>
                              <td className="py-2.5 pr-4 font-medium text-slate-900">
                                {review.integrity_risk_score}
                              </td>
                              <td className="py-2.5">
                                <Badge variant="warning">{review.proctoring_status}</Badge>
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

            <section id="scholarships">
              <Card>
                <CardHeader>
                  <CardTitle>Scholarship Approvals</CardTitle>
                  <CardDescription>
                    Fee waiver recommendations generated from admission test scores.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {state.pendingAwards.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                      No scholarship recommendations waiting for approval.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-slate-200 text-xs text-slate-500">
                          <tr>
                            <th className="py-2 pr-4">Award ID</th>
                            <th className="py-2 pr-4">Waiver</th>
                            <th className="py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {state.pendingAwards.map((award) => (
                            <tr key={award.id}>
                              <td className="py-2.5 pr-4 font-mono text-xs text-slate-700">
                                {award.id.slice(0, 8)}...
                              </td>
                              <td className="py-2.5 pr-4 font-semibold text-emerald-700">
                                {award.recommended_percent}%
                              </td>
                              <td className="py-2.5">
                                <Badge variant="warning">{award.status}</Badge>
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
        </div>
      )}
    </PortalShell>
  );
}
