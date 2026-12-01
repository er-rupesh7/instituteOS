import { CalendarCheck, CreditCard, FileCheck2, Home } from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
    invoices: (invRes.data ?? []) as InvoiceItem[],
    payments: (payRes.data ?? []) as PaymentHistoryItem[],
    paymentSettings: (setRes.data ?? null) as InstitutePaymentInfo | null,
  };
}

export default async function ParentPortalPage() {
  const feeData = await getParentFeeData();

  return (
    <PortalShell
      portalTitle="Parent Portal"
      portalSubtitle="Guardian Consent • Progress Reports • Fees"
      variant="bottom-nav"
      navItems={PARENT_NAV}
    >
      <div className="space-y-6">
        <Card id="consent">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Minor Privacy & Camera Proctoring Consent</CardTitle>
              <Badge variant="warning">Guardian Verification Required</Badge>
            </div>
            <CardDescription>
              CoachHub requires explicit guardian consent before any minor student takes a camera-proctored online test.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/login/otp"
              className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Parent OTP Sign In
            </Link>
          </CardContent>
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
            <CardTitle>Attendance & Academic Reports</CardTitle>
            <CardDescription>
              View daily batch attendance alerts, evaluated test percentiles, level placement, and remedial progress.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </PortalShell>
  );
}
