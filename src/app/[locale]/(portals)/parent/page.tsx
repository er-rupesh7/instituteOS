import { CalendarCheck, CreditCard, FileCheck2, Home, ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";
import { validateEnvironment } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ManualPaymentCenter,
  type InstitutePaymentInfo,
  type InvoiceItem,
  type PaymentHistoryItem,
} from "@/components/modules/ManualPaymentCenter";

const PARENT_NAV = [
  { href: "/parent", label: "Summary", icon: <Home className="h-4 w-4" /> },
  { href: "/parent#consent", label: "Consent", icon: <FileCheck2 className="h-4 w-4" /> },
  { href: "/parent#attendance", label: "Attendance", icon: <CalendarCheck className="h-4 w-4" /> },
  { href: "/parent#fees", label: "Fees", icon: <CreditCard className="h-4 w-4" /> },
] as const;

async function getParentFeeData() {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return {
      supabaseReady: false,
      authenticated: false,
      invoices: [] as InvoiceItem[],
      payments: [] as PaymentHistoryItem[],
      paymentSettings: null as InstitutePaymentInfo | null,
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      supabaseReady: true,
      authenticated: false,
      invoices: [] as InvoiceItem[],
      payments: [] as PaymentHistoryItem[],
      paymentSettings: null as InstitutePaymentInfo | null,
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: links } = await admin
    .from("student_guardians")
    .select("organization_id, student_id, guardians!inner(user_id)")
    .eq("guardians.user_id", user.id);

  if (!links || links.length === 0) {
    return {
      supabaseReady: true,
      authenticated: true,
      invoices: [] as InvoiceItem[],
      payments: [] as PaymentHistoryItem[],
      paymentSettings: null as InstitutePaymentInfo | null,
    };
  }

  const orgId = links[0]!.organization_id;
  const studentIds = links.map((l) => l.student_id);

  const [invRes, payRes, setRes] = await Promise.all([
    admin
      .from("fee_invoices")
      .select("id, invoice_number, title, net_amount_inr, paid_amount_inr, due_date, status")
      .eq("organization_id", orgId)
      .in("student_id", studentIds)
      .order("created_at", { ascending: false }),
    admin
      .from("fee_payments")
      .select(
        "id, invoice_id, amount_inr, payment_method, utr_reference, payment_date, status, rejection_reason, submitted_at",
      )
      .eq("organization_id", orgId)
      .in("student_id", studentIds)
      .order("submitted_at", { ascending: false }),
    admin
      .from("institute_payment_settings")
      .select(
        "upi_id, account_holder_name, bank_account_number, ifsc_code, bank_name, payment_instructions, accepted_methods, require_payment_proof",
      )
      .eq("organization_id", orgId)
      .maybeSingle(),
  ]);

  return {
    supabaseReady: true,
    authenticated: true,
    invoices: (invRes.data ?? []) as InvoiceItem[],
    payments: (payRes.data ?? []) as PaymentHistoryItem[],
    paymentSettings: (setRes.data ?? null) as InstitutePaymentInfo | null,
  };
}

export default async function ParentPortalPage() {
  const feeData = await getParentFeeData();

  return (
    <PortalShell
      portalTitle="Parent Trust Portal"
      portalSubtitle="Guardian Consent • Attendance • Progress • Fees"
      variant="bottom-nav"
      tone="parent"
      navItems={PARENT_NAV}
    >
      <div className="space-y-6">
        <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Guardian Verified Access
              </Badge>
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                Stay Informed on Your Child&apos;s Learning &amp; Safety
              </h1>
              <p className="max-w-2xl text-xs text-slate-600 sm:text-sm">
                Review camera proctoring permissions, monitor daily attendance and test progress, and submit or track verified tuition fee receipts.
              </p>
            </div>
            {!feeData.authenticated ? (
              <Link
                href="/login/otp?role=parent"
                className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Parent OTP Sign In
              </Link>
            ) : null}
          </div>
        </section>

        <Card id="consent">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Minor Privacy &amp; Camera Proctoring Consent</CardTitle>
              <Badge variant="warning">Guardian Verification</Badge>
            </div>
            <CardDescription>
              Explicit guardian consent is required before any minor student takes a camera-proctored online test or has achievement results published.
            </CardDescription>
          </CardHeader>
        </Card>

        <section id="fees">
          <ManualPaymentCenter
            supabaseReady={feeData.supabaseReady}
            invoices={feeData.invoices}
            payments={feeData.payments}
            paymentSettings={feeData.paymentSettings}
          />
        </section>

        <Card id="attendance">
          <CardHeader>
            <CardTitle>Attendance &amp; Academic Reports</CardTitle>
            <CardDescription>
              Daily batch attendance alerts, evaluated test percentiles, level placement, and remedial mentoring updates appear here.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </PortalShell>
  );
}
