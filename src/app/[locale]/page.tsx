import { useTranslations } from "next-intl";
import {
  BookOpenCheck,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "@/components/layouts/LocaleSwitcher";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { loadDeploymentBrandingConfig } from "@/lib/branding/resolver";
import { validateEnvironment } from "@/lib/env";

const LIFECYCLE_STAGES = [
  "Enquiry",
  "Registration",
  "Parent Consent",
  "Admission Test",
  "Evaluation",
  "Scholarship",
  "Admission",
  "Batch Allocation",
  "Classes",
  "DPPs",
  "Attendance",
  "Fees",
  "Student Progress",
  "Parent Reports",
] as const;

export default function HomePage() {
  const t = useTranslations();
  const branding = loadDeploymentBrandingConfig();
  const envStatus = validateEnvironment();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
            <span
              className="flex h-9 w-9 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: branding.primaryColor }}
            >
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="text-base sm:text-lg">{branding.instituteName}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <LocaleSwitcher />
            <Link
              href="/login/otp"
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 hover:bg-slate-50 sm:text-sm"
            >
              {t("nav.studentLogin")}
            </Link>
            <Link
              href="/login/staff"
              className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-3 text-xs font-medium text-white hover:bg-blue-800 sm:text-sm"
            >
              {t("nav.staffLogin")}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-12 px-3 py-8 sm:px-6 sm:py-12">
        {!envStatus.supabaseServerReady ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <strong>Development / Setup Mode:</strong> Supabase credentials are not configured yet (
            <code>{envStatus.missingKeys.join(", ")}</code>). Follow{" "}
            <code>docs/SUPABASE_SETUP.md</code> to connect your database.
          </div>
        ) : null}

        <section className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-10">
          <Badge className="mb-4">{t("landing.badge")}</Badge>
          <h1 className="max-w-3xl text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {t("landing.title")}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            {t("landing.subtitle")}
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link
              href="/onboarding"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"
            >
              {t("landing.ctaPrimary")}
            </Link>
            <Link
              href="/login/otp"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              {t("landing.ctaSecondary")}
            </Link>
            <Link
              href="/demo-academy"
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-200"
            >
              Sample Microsite
            </Link>
          </div>
        </section>

        <section aria-labelledby="workflow-heading">
          <h2 id="workflow-heading" className="mb-4 text-lg font-bold text-slate-900 sm:text-xl">
            {t("landing.workflowTitle")}
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
            {LIFECYCLE_STAGES.map((stage, idx) => (
              <div
                key={stage}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs font-medium text-slate-800 shadow-xs"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[11px] font-bold text-blue-700">
                  {idx + 1}
                </span>
                <span className="truncate">{stage}</span>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="portals-heading">
          <h2 id="portals-heading" className="mb-4 text-lg font-bold text-slate-900 sm:text-xl">
            {t("landing.modulesTitle")}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader>
                <Building2 className="mb-2 h-6 w-6 text-blue-700" />
                <CardTitle>{t("landing.portalAdmin")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-slate-600">
                  {t("landing.portalAdminDesc")}
                </p>
                <Link
                  href="/admin"
                  className="inline-flex min-h-10 items-center text-sm font-semibold text-blue-700 hover:underline"
                >
                  Open Admin Portal →
                </Link>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <BookOpenCheck className="mb-2 h-6 w-6 text-emerald-700" />
                <CardTitle>{t("landing.portalTeacher")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-slate-600">
                  {t("landing.portalTeacherDesc")}
                </p>
                <Link
                  href="/teacher"
                  className="inline-flex min-h-10 items-center text-sm font-semibold text-emerald-700 hover:underline"
                >
                  Open Teacher Portal →
                </Link>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <ClipboardCheck className="mb-2 h-6 w-6 text-indigo-700" />
                <CardTitle>{t("landing.portalStudent")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-slate-600">
                  {t("landing.portalStudentDesc")}
                </p>
                <Link
                  href="/student"
                  className="inline-flex min-h-10 items-center text-sm font-semibold text-indigo-700 hover:underline"
                >
                  Open Student Portal →
                </Link>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <ShieldCheck className="mb-2 h-6 w-6 text-amber-700" />
                <CardTitle>{t("landing.portalParent")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-slate-600">
                  {t("landing.portalParentDesc")}
                </p>
                <Link
                  href="/parent"
                  className="inline-flex min-h-10 items-center text-sm font-semibold text-amber-700 hover:underline"
                >
                  Open Parent Portal →
                </Link>
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-3 sm:p-6">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
            <div>
              <p className="text-sm font-semibold">Tenant-Isolated PostgreSQL RLS</p>
              <p className="mt-1 text-xs text-slate-600">
                Strict organization isolation, server-resolved memberships, and isolated answer keys.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
            <div>
              <p className="text-sm font-semibold">Fair Human-Reviewed Proctoring</p>
              <p className="mt-1 text-xs text-slate-600">
                Guardian consent gate, private snapshots, and zero automated student penalties.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Users className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700" />
            <div>
              <p className="text-sm font-semibold">Super Admin Control Plane</p>
              <p className="mt-1 text-xs text-slate-600">
                Manage coaching tenants and SaaS plans from{" "}
                <Link href="/super-admin" className="font-semibold text-blue-700 underline">
                  /super-admin
                </Link>
                .
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
