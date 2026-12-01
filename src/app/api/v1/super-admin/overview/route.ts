import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { AuthContextError } from "@/lib/auth/tenant";
import { resolveSuperAdminContext } from "@/lib/auth/super-admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";

export async function GET(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    await resolveSuperAdminContext(request);
    const admin = createSupabaseAdminClient();

    const [
      orgsRes,
      subsRes,
      membershipsRes,
      studentsRes,
      paymentsRes,
      auditRes,
      settingsRes,
      plansRes,
    ] = await Promise.all([
      admin
        .from("organizations")
        .select(
          "id, name, slug, status, default_locale, primary_color, created_at, organization_branding(institute_name, short_name, logo_url, primary_color, custom_domain)",
        )
        .order("created_at", { ascending: false }),
      admin
        .from("saas_subscriptions")
        .select(
          "organization_id, status, current_period_start, current_period_end, saas_plans(code, name, price_monthly_inr, max_students, max_storage_gb)",
        ),
      admin
        .from("organization_memberships")
        .select("organization_id, role, status"),
      admin.from("students").select("id, organization_id, status"),
      admin
        .from("fee_payments")
        .select("organization_id, amount_inr, status"),
      admin
        .from("audit_logs")
        .select(
          "id, organization_id, actor_role, action, entity_type, entity_id, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(50),
      admin.from("platform_settings").select("*"),
      admin
        .from("saas_plans")
        .select("*")
        .order("price_monthly_inr", { ascending: true }),
    ]);

    const memberships = membershipsRes.data ?? [];
    const students = studentsRes.data ?? [];
    const payments = paymentsRes.data ?? [];
    const subscriptions = subsRes.data ?? [];

    const roleCounts = {
      students: students.length,
      teachers: memberships.filter((m) => m.role === "teacher" && m.status === "active").length,
      staff: memberships.filter(
        (m) =>
          (m.role === "owner" || m.role === "admin" || m.role === "counsellor") &&
          m.status === "active",
      ).length,
      parents: memberships.filter((m) => m.role === "parent" && m.status === "active").length,
    };

    const subMap = new Map(subscriptions.map((s) => [s.organization_id, s]));

    const institutes = (orgsRes.data ?? []).map((org) => {
      const orgStudents = students.filter((s) => s.organization_id === org.id);
      const orgMembers = memberships.filter((m) => m.organization_id === org.id);
      const orgPayments = payments.filter((p) => p.organization_id === org.id);
      const verifiedRevenueInr = orgPayments
        .filter((p) => p.status === "received" || p.status === "captured")
        .reduce((acc, p) => acc + Number(p.amount_inr), 0);
      const pendingVerificationCount = orgPayments.filter(
        (p) => p.status === "pending_verification",
      ).length;

      return {
        ...org,
        subscription: subMap.get(org.id) ?? null,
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
          verifiedRevenueInr: Math.round(verifiedRevenueInr * 100) / 100,
          pendingVerificationCount,
        },
      };
    });

    const totalPlatformFeeActivityInr = institutes.reduce(
      (sum, inst) => sum + inst.stats.verifiedRevenueInr,
      0,
    );

    const activeSubscriptionsRevenueInr = subscriptions
      .filter((s) => s.status === "active")
      .reduce((sum, s) => {
        const plan = s.saas_plans as unknown as {
          price_monthly_inr?: number;
        } | null;
        return sum + Number(plan?.price_monthly_inr ?? 0);
      }, 0);

    return apiSuccess({
      summary: {
        totalInstitutes: institutes.length,
        activeInstitutes: institutes.filter((i) => i.status === "active").length,
        suspendedInstitutes: institutes.filter((i) => i.status === "suspended")
          .length,
        ...roleCounts,
        monthlyRecurringRevenueInr: activeSubscriptionsRevenueInr,
        totalVerifiedFeeVolumeInr:
          Math.round(totalPlatformFeeActivityInr * 100) / 100,
      },
      institutes,
      plans: plansRes.data ?? [],
      auditLogs: auditRes.data ?? [],
      platformSettings: settingsRes.data ?? [],
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError(
      "INTERNAL_ERROR",
      "Unexpected error loading Super Admin overview",
      500,
    );
  }
}
