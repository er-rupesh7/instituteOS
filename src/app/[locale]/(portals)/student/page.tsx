import { BookOpenCheck, ClipboardList, CreditCard, Home, TrendingUp } from "lucide-react";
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

const STUDENT_NAV = [
  { href: "/student", label: "Home", icon: <Home className="h-4 w-4" /> },
  { href: "/student#tests", label: "Tests", icon: <ClipboardList className="h-4 w-4" /> },
  { href: "/student#fees", label: "Fees", icon: <CreditCard className="h-4 w-4" /> },
  { href: "/student#progress", label: "DPPs & Progress", icon: <TrendingUp className="h-4 w-4" /> },
] as const;

async function getStudentData() {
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
  const { data: student } = await admin
    .from("students")
    .select("id, organization_id")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!student) {
    return {
      supabaseReady: true,
      authenticated: true,
      invoices: [] as InvoiceItem[],
      payments: [] as PaymentHistoryItem[],
      paymentSettings: null as InstitutePaymentInfo | null,
    };
  }

  const [invRes, payRes, setRes] = await Promise.all([
    admin
      .from("fee_invoices")
      .select("id, invoice_number, title, net_amount_inr, paid_amount_inr, due_date, status")
      .eq("organization_id", student.organization_id)
      .eq("student_id", student.id)
      .order("created_at", { ascending: false }),
    admin
      .from("fee_payments")
      .select(
        "id, invoice_id, amount_inr, payment_method, utr_reference, payment_date, status, rejection_reason, submitted_at",
      )
      .eq("organization_id", student.organization_id)
      .eq("student_id", student.id)
      .order("submitted_at", { ascending: false }),
    admin
      .from("institute_payment_settings")
      .select(
        "upi_id, account_holder_name, bank_account_number, ifsc_code, bank_name, payment_instructions, accepted_methods, require_payment_proof",
      )
      .eq("organization_id", student.organization_id)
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

export default async function StudentPortalPage() {
  const data = await getStudentData();

  return (
    <PortalShell
      portalTitle="Student Portal"
      portalSubtitle="Tests • Fees • DPPs • Scorecards"
      variant="bottom-nav"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-6">
        <Card id="tests">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Online Tests & Admission Assessments</CardTitle>
              <Badge variant="success">Server-Timed & Autosaved</Badge>
            </div>
            <CardDescription>
              Sign in via Mobile OTP to view active tests assigned by your coaching institute.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {!data.authenticated ? (
              <Link
                href="/login/otp"
                className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Student Mobile OTP Sign In
              </Link>
            ) : null}
            <Link
              href="/student/exam/demo-preview"
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Preview Exam Runner UI
            </Link>
          </CardContent>
        </Card>

        <section id="fees">
          <ManualPaymentCenter
            supabaseReady={data.supabaseReady}
            invoices={data.invoices}
            payments={data.payments}
            paymentSettings={data.paymentSettings}
          />
        </section>

        <div className="grid gap-4 sm:grid-cols-2" id="progress">
          <Card>
            <CardHeader>
              <BookOpenCheck className="mb-1 h-5 w-5 text-blue-700" />
              <CardTitle>Daily Practice Problems (DPPs)</CardTitle>
              <CardDescription>
                Targeted practice sheets matched to your current batch level (A+ to D) and weak topics.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Scorecards & Remedial Support</CardTitle>
              <CardDescription>
                Topic-by-topic accuracy, mentor feedback, and retest recommendations appear here once tests are evaluated.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    </PortalShell>
  );
}
