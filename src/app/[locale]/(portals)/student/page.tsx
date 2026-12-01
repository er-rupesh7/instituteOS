import { Award, BookOpenCheck, ClipboardList, CreditCard, Home, TrendingUp } from "lucide-react";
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
      studentName: null as string | null,
      targetExam: null as string | null,
      currentLevel: null as string | null,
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
      studentName: null as string | null,
      targetExam: null as string | null,
      currentLevel: null as string | null,
      invoices: [] as InvoiceItem[],
      payments: [] as PaymentHistoryItem[],
      paymentSettings: null as InstitutePaymentInfo | null,
    };
  }

  const admin = createSupabaseAdminClient();
  const { data: student } = await admin
    .from("students")
    .select("id, organization_id, full_name, target_exam, current_level")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();

  if (!student) {
    return {
      supabaseReady: true,
      authenticated: true,
      studentName: null as string | null,
      targetExam: null as string | null,
      currentLevel: null as string | null,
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
    studentName: student.full_name,
    targetExam: student.target_exam,
    currentLevel: student.current_level,
    invoices: (invRes.data ?? []) as InvoiceItem[],
    payments: (payRes.data ?? []) as PaymentHistoryItem[],
    paymentSettings: (setRes.data ?? null) as InstitutePaymentInfo | null,
  };
}

export default async function StudentPortalPage() {
  const data = await getStudentData();

  return (
    <PortalShell
      portalTitle={data.studentName ? `Hi, ${data.studentName}` : "Student Learning Portal"}
      portalSubtitle="Tests • DPPs • Level Progress • Fee Receipts"
      variant="bottom-nav"
      tone="student"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-6">
        <section className="rounded-2xl bg-gradient-to-r from-indigo-700 to-blue-700 p-5 text-white shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold">
                  <Award className="h-3.5 w-3.5" />
                  {data.currentLevel ? `Batch Level: ${data.currentLevel}` : "Exam & Practice Hub"}
                </span>
                {data.targetExam ? (
                  <span className="rounded-full bg-white/15 px-3 py-0.5 text-xs">
                    Target: {data.targetExam}
                  </span>
                ) : null}
              </div>
              <h1 className="text-xl font-bold sm:text-2xl">
                {data.studentName
                  ? `Stay sharp, ${data.studentName}`
                  : "Your Assessments, DPPs & Scorecards"}
              </h1>
              <p className="max-w-2xl text-xs text-indigo-100 sm:text-sm">
                Timed online tests with offline-safe autosave, daily practice targets, and clear topic mastery tracking.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {!data.authenticated ? (
                <Link
                  href="/login/otp?role=student"
                  className="inline-flex min-h-11 items-center rounded-lg bg-white px-4 text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  Student OTP Sign In
                </Link>
              ) : null}
              <Link
                href="/student/exam/demo-preview"
                className="inline-flex min-h-11 items-center rounded-lg border border-white/30 bg-white/10 px-4 text-sm font-semibold text-white hover:bg-white/20"
              >
                Open Exam Runner Preview
              </Link>
            </div>
          </div>
        </section>

        <Card id="tests">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Assigned Tests &amp; Assessments</CardTitle>
              <Badge variant="default">Server-Timed</Badge>
            </div>
            <CardDescription>
              {data.authenticated
                ? "Active tests scheduled by your institute will appear here once published."
                : "Sign in with your registered mobile number via OTP to unlock your scheduled institute tests."}
            </CardDescription>
          </CardHeader>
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
              <BookOpenCheck className="mb-1 h-5 w-5 text-indigo-700" />
              <CardTitle>Daily Practice Problems (DPPs)</CardTitle>
              <CardDescription>
                Targeted practice sheets matched to your batch level (A+ to D) and weak chapters.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <TrendingUp className="mb-1 h-5 w-5 text-emerald-700" />
              <CardTitle>Scorecards &amp; Remedial Support</CardTitle>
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
