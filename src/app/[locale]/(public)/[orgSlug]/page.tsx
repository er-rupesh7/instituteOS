import { notFound } from "next/navigation";
import { Award, BookOpen, CalendarCheck, GraduationCap } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/supabase/browser";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PublicEnquiryForm } from "@/components/modules/PublicEnquiryForm";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";

interface MicrositeData {
  name: string;
  slug: string;
  headline: string;
  subheadline: string;
  courses: readonly { title: string; target: string; schedule: string }[];
}

async function loadMicrosite(orgSlug: string): Promise<MicrositeData | null> {
  if (isSupabaseConfigured()) {
    try {
      const admin = createSupabaseAdminClient();
      const { data: org } = await admin
        .from("organizations")
        .select("id, name, slug, status")
        .eq("slug", orgSlug)
        .maybeSingle();

      if (org && org.status === "active") {
        const { data: page } = await admin
          .from("website_pages")
          .select("title, content_json")
          .eq("organization_id", org.id)
          .eq("slug", "home")
          .eq("is_published", true)
          .maybeSingle();

        const content = (page?.content_json ?? {}) as {
          headline?: string;
          subheadline?: string;
          courses?: { title: string; target: string; schedule: string }[];
        };

        return {
          name: org.name,
          slug: org.slug,
          headline:
            content.headline ??
            `Admissions Open at ${org.name} — Scholarship Test & Batches`,
          subheadline:
            content.subheadline ??
            "Structured classroom & online test series with personalized level placement, DPPs, and weekly parent progress reports.",
          courses: content.courses ?? [
            {
              title: "2-Year Integrated NEET / JEE",
              target: "Class 11 Students",
              schedule: "Morning & Evening Batches",
            },
            {
              title: "1-Year Intensive Rankers Batch",
              target: "Class 12 / Repeaters",
              schedule: "Daily Practice + Weekly Mock",
            },
            {
              title: "Foundation Excellence",
              target: "Class 8 – 10",
              schedule: "Boards + Olympiad Prep",
            },
          ],
        };
      }
    } catch {
      // Fall through to demo-academy check
    }
  }

  if (orgSlug === "demo-academy") {
    return {
      name: "Apex Science Academy (Sample)",
      slug: "demo-academy",
      headline: "Admissions Open 2027 — Scholarship Cum Admission Test",
      subheadline:
        "Experience a live CoachHub institute microsite: register for the admission test, verify guardian consent, and earn up to 75% merit scholarship.",
      courses: [
        {
          title: "Arjuna JEE Advanced",
          target: "Class 11 & 12",
          schedule: "Level A+ / A Batches",
        },
        {
          title: "Sankalp NEET Medical",
          target: "Class 11, 12 & Dropper",
          schedule: "Daily NCERT + DPP Drilling",
        },
        {
          title: "Foundation Olympiads",
          target: "Class 8 – 10",
          schedule: "Concept Mastery + Remedial Support",
        },
      ],
    };
  }

  return null;
}

export default async function InstituteMicrositePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const site = await loadMicrosite(orgSlug);

  if (!site) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 text-white">
              <GraduationCap className="h-5 w-5" />
            </span>
            <span className="truncate text-base font-bold">{site.name}</span>
          </div>
          <Link
            href="/login/otp"
            className="inline-flex min-h-10 items-center rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 sm:text-sm"
          >
            Student / Parent Login
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-3 py-6 sm:px-6 sm:py-10">
        <section className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <Badge>Scholarship & Batch Admissions</Badge>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
              {site.headline}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              {site.subheadline}
            </p>
            <div className="grid gap-3 pt-2 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <Award className="mb-1 h-5 w-5 text-blue-700" />
                <p className="text-xs font-semibold">Merit Scholarships</p>
                <p className="text-xs text-slate-500">Transparent policy slabs</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <BookOpen className="mb-1 h-5 w-5 text-emerald-700" />
                <p className="text-xs font-semibold">Targeted DPPs</p>
                <p className="text-xs text-slate-500">Weak-topic remediation</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <CalendarCheck className="mb-1 h-5 w-5 text-amber-700" />
                <p className="text-xs font-semibold">Parent Reports</p>
                <p className="text-xs text-slate-500">Attendance & fee clarity</p>
              </div>
            </div>
          </div>

          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Enquire / Register for Admission Test</CardTitle>
            </CardHeader>
            <CardContent>
              <PublicEnquiryForm orgSlug={site.slug} />
            </CardContent>
          </Card>
        </section>

        <section>
          <h2 className="mb-4 text-lg font-bold text-slate-900">
            Academic Programs
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            {site.courses.map((c) => (
              <Card key={c.title}>
                <CardHeader>
                  <CardTitle className="text-base">{c.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-xs text-slate-600">
                  <p>
                    <strong className="text-slate-800">Eligibility:</strong>{" "}
                    {c.target}
                  </p>
                  <p>
                    <strong className="text-slate-800">Format:</strong>{" "}
                    {c.schedule}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
