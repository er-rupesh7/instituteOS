import {
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  GraduationCap,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  Quote,
  Star,
  Users,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "@/components/layouts/LocaleSwitcher";
import { PublicEnquiryForm } from "@/components/modules/PublicEnquiryForm";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PublicInstitutePayload } from "@/lib/website/loader";
import type { WebsiteSection } from "@/lib/website/sections";

function renderSection(
  section: WebsiteSection,
  payload: PublicInstitutePayload,
) {
  const { branding, courses, faculty, toppers, testimonials, announcements, upcomingTests } =
    payload;
  const primaryStyle = { backgroundColor: branding.primaryColor };

  switch (section.type) {
    case "hero":
      return (
        <section
          key={section.id}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="grid gap-6 p-5 sm:p-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-7">
              {section.badgeText ? (
                <Badge>{section.badgeText}</Badge>
              ) : null}
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                {section.title}
              </h1>
              {section.subtitle ? (
                <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                  {section.subtitle}
                </p>
              ) : null}
              {section.body ? (
                <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {section.body}
                </p>
              ) : null}

              {section.highlights.length > 0 ? (
                <ul className="grid gap-2 pt-1 sm:grid-cols-3">
                  {section.highlights.map((h) => (
                    <li
                      key={h}
                      className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs font-medium text-slate-800"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:flex-wrap">
                <a
                  href={section.ctaHref || "#enquiry"}
                  style={primaryStyle}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-95"
                >
                  {section.ctaLabel || "Enquire for Admission"}
                </a>
                <Link
                  href="/login/otp?role=student"
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Student Login
                </Link>
                <Link
                  href="/login/otp?role=parent"
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100"
                >
                  Parent Login
                </Link>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 lg:col-span-5">
              {section.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={section.imageUrl}
                  alt={branding.instituteName}
                  className="h-56 w-full rounded-lg object-cover"
                />
              ) : (
                <div className="space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Quick Portal Access
                  </p>
                  <div className="space-y-2.5">
                    <Link
                      href="/login/otp?role=student"
                      className="flex min-h-12 items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:border-blue-400"
                    >
                      <span>1. Student Portal (Tests, DPPs, Fees)</span>
                      <span className="text-blue-700">→</span>
                    </Link>
                    <Link
                      href="/login/otp?role=parent"
                      className="flex min-h-12 items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-900 hover:border-blue-400"
                    >
                      <span>2. Parent Portal (Reports, Consent, Fees)</span>
                      <span className="text-blue-700">→</span>
                    </Link>
                    <Link
                      href="/login/staff"
                      className="flex min-h-10 items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-slate-600 hover:bg-white"
                    >
                      <span>Management &amp; Faculty Sign In</span>
                      <span>→</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      );

    case "announcement_banner":
      return (
        <section key={section.id} id="announcements" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {section.badgeText ? (
                <Badge variant="warning" className="mb-1">
                  {section.badgeText}
                </Badge>
              ) : null}
              <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
              {section.subtitle ? (
                <p className="text-sm text-slate-600">{section.subtitle}</p>
              ) : null}
            </div>
          </div>

          {announcements.length === 0 && upcomingTests.length === 0 ? (
            <Card>
              <CardContent className="p-5 text-sm text-slate-600">
                No active admission or test notices published right now. Submit an enquiry below to receive upcoming scholarship test dates.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {announcements.map((a) => (
                <Card key={a.id} className="border-amber-200 bg-amber-50/40">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="warning" className="gap-1 uppercase">
                        <Megaphone className="h-3 w-3" /> {a.category.replace("_", " ")}
                      </Badge>
                    </div>
                    <CardTitle className="text-base">{a.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-sm text-slate-700">
                    <p>{a.summary}</p>
                    {a.cta_label ? (
                      <a
                        href={a.cta_href || "#enquiry"}
                        className="inline-flex text-xs font-semibold text-blue-700 hover:underline"
                      >
                        {a.cta_label} →
                      </a>
                    ) : null}
                  </CardContent>
                </Card>
              ))}

              {upcomingTests.map((t) => (
                <Card key={t.id}>
                  <CardHeader>
                    <Badge className="w-fit gap-1 uppercase">
                      <CalendarClock className="h-3 w-3" /> {t.test_type} Test
                    </Badge>
                    <CardTitle className="text-base">{t.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-slate-600 space-y-1">
                    <p>Duration: {t.duration_minutes} minutes</p>
                    {t.starts_at ? (
                      <p>Scheduled: {new Date(t.starts_at).toLocaleString()}</p>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      );

    case "text_image":
      return (
        <section
          key={section.id}
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8"
        >
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-7">
              {section.badgeText ? <Badge>{section.badgeText}</Badge> : null}
              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {section.title}
              </h2>
              {section.subtitle ? (
                <p className="text-sm font-medium text-slate-700">
                  {section.subtitle}
                </p>
              ) : null}
              {section.body ? (
                <p className="text-sm leading-relaxed text-slate-600">
                  {section.body}
                </p>
              ) : null}
              {section.highlights.length > 0 ? (
                <ul className="space-y-2 pt-2">
                  {section.highlights.map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-2 text-sm text-slate-700"
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="lg:col-span-5">
              {section.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={section.imageUrl}
                  alt={section.title}
                  className="h-60 w-full rounded-xl object-cover"
                />
              ) : (
                <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-center">
                  <div className="rounded-lg bg-white p-4 shadow-xs">
                    <BookOpen className="mx-auto mb-1 h-5 w-5 text-blue-700" />
                    <p className="text-xs font-semibold">Daily Practice (DPPs)</p>
                  </div>
                  <div className="rounded-lg bg-white p-4 shadow-xs">
                    <Award className="mx-auto mb-1 h-5 w-5 text-emerald-700" />
                    <p className="text-xs font-semibold">Merit Scholarships</p>
                  </div>
                  <div className="rounded-lg bg-white p-4 shadow-xs">
                    <Users className="mx-auto mb-1 h-5 w-5 text-indigo-700" />
                    <p className="text-xs font-semibold">Remedial Mentoring</p>
                  </div>
                  <div className="rounded-lg bg-white p-4 shadow-xs">
                    <GraduationCap className="mx-auto mb-1 h-5 w-5 text-amber-700" />
                    <p className="text-xs font-semibold">Parent Transparency</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      );

    case "course_cards":
      return (
        <section key={section.id} id="courses" className="space-y-4">
          <div>
            {section.badgeText ? (
              <Badge className="mb-1">{section.badgeText}</Badge>
            ) : null}
            <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
            {section.subtitle ? (
              <p className="text-sm text-slate-600">{section.subtitle}</p>
            ) : null}
          </div>

          {courses.length === 0 ? (
            <Card>
              <CardContent className="p-5 text-sm text-slate-600">
                Course and batch schedules will appear here once published by institute management.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <Card key={c.id}>
                  <CardHeader>
                    <Badge variant="neutral" className="w-fit">
                      {c.target_exam}
                    </Badge>
                    <CardTitle className="text-base">{c.title}</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-1.5 text-xs text-slate-600">
                    {c.eligibility ? (
                      <p>
                        <strong className="text-slate-800">Eligibility:</strong>{" "}
                        {c.eligibility}
                      </p>
                    ) : null}
                    {c.batch_schedule ? (
                      <p>
                        <strong className="text-slate-800">Schedule:</strong>{" "}
                        {c.batch_schedule}
                      </p>
                    ) : null}
                    {c.fee_summary ? (
                      <p className="font-medium text-blue-700">{c.fee_summary}</p>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      );

    case "faculty_grid":
      return (
        <section key={section.id} id="faculty" className="space-y-4">
          <div>
            {section.badgeText ? (
              <Badge className="mb-1">{section.badgeText}</Badge>
            ) : null}
            <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
            {section.subtitle ? (
              <p className="text-sm text-slate-600">{section.subtitle}</p>
            ) : null}
          </div>

          {faculty.length === 0 ? (
            <Card>
              <CardContent className="p-5 text-sm text-slate-600">
                Faculty profiles will appear here once published by institute management.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {faculty.map((f) => (
                <Card key={f.id}>
                  <CardHeader className="flex flex-row items-center gap-3">
                    {f.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={f.photo_url}
                        alt={f.full_name}
                        className="h-14 w-14 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-50 text-base font-bold text-blue-700">
                        {f.full_name
                          .split(" ")
                          .map((p) => p[0])
                          .slice(0, 2)
                          .join("")}
                      </div>
                    )}
                    <div className="min-w-0">
                      <CardTitle className="truncate text-base">
                        {f.full_name}
                      </CardTitle>
                      <p className="truncate text-xs font-medium text-blue-700">
                        {f.subject_specialty} • {f.designation}
                      </p>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-1 text-xs text-slate-600">
                    {f.qualification ? (
                      <p>
                        <strong>Qualification:</strong> {f.qualification} (
                        {f.experience_years} yrs)
                      </p>
                    ) : null}
                    {f.bio ? <p>{f.bio}</p> : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      );

    case "topper_grid":
      return (
        <section key={section.id} id="results" className="space-y-4">
          <div>
            {section.badgeText ? (
              <Badge variant="success" className="mb-1">
                {section.badgeText}
              </Badge>
            ) : null}
            <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
            {section.subtitle ? (
              <p className="text-sm text-slate-600">{section.subtitle}</p>
            ) : null}
          </div>

          {toppers.length === 0 ? (
            <Card>
              <CardContent className="p-5 text-sm text-slate-600">
                Student achievements and ranks are published only after explicit student and guardian consent.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {toppers.map((tp) => (
                <Card key={tp.id}>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <Badge variant="success">
                        {tp.exam_name} • {tp.achievement_year}
                      </Badge>
                      <Award className="h-4 w-4 text-amber-600" />
                    </div>
                    <CardTitle className="text-base">{tp.student_name}</CardTitle>
                    <p className="text-sm font-bold text-blue-700">
                      {tp.rank_or_score}
                    </p>
                  </CardHeader>
                  {tp.quote ? (
                    <CardContent className="text-xs italic text-slate-600">
                      &ldquo;{tp.quote}&rdquo;
                    </CardContent>
                  ) : null}
                </Card>
              ))}
            </div>
          )}
        </section>
      );

    case "testimonials":
      return (
        <section key={section.id} id="testimonials" className="space-y-4">
          <div>
            {section.badgeText ? (
              <Badge className="mb-1">{section.badgeText}</Badge>
            ) : null}
            <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
            {section.subtitle ? (
              <p className="text-sm text-slate-600">{section.subtitle}</p>
            ) : null}
          </div>

          {testimonials.length === 0 ? (
            <Card>
              <CardContent className="p-5 text-sm text-slate-600">
                Parent and student testimonials will appear here once published.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {testimonials.map((tm) => (
                <Card key={tm.id}>
                  <CardHeader className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Quote className="h-4 w-4 text-blue-700" />
                      <div className="flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: tm.rating }).map((_, idx) => (
                          <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                        ))}
                      </div>
                    </div>
                    <p className="text-sm text-slate-700">&ldquo;{tm.quote}&rdquo;</p>
                  </CardHeader>
                  <CardContent className="text-xs text-slate-500">
                    <strong className="text-slate-800">{tm.author_name}</strong>{" "}
                    ({tm.author_role})
                    {tm.cohort_label ? ` • ${tm.cohort_label}` : ""}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </section>
      );

    case "admission_cta":
      return (
        <section
          key={section.id}
          id="enquiry"
          className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-8"
        >
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              {section.badgeText ? <Badge>{section.badgeText}</Badge> : null}
              <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
                {section.title}
              </h2>
              {section.subtitle ? (
                <p className="text-sm text-slate-600">{section.subtitle}</p>
              ) : null}
            </div>
            <div className="lg:col-span-7">
              <PublicEnquiryForm
                orgSlug={payload.organizationSlug}
                courseOptions={courses.map((c) => c.title)}
              />
            </div>
          </div>
        </section>
      );

    case "gallery":
      return (
        <section key={section.id} id="gallery" className="space-y-4">
          <h2 className="text-xl font-bold text-slate-900">{section.title}</h2>
          {section.galleryItems.length === 0 ? (
            <Card>
              <CardContent className="p-5 text-sm text-slate-600">
                Campus and laboratory photos can be added in the Website Builder.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {section.galleryItems.map((g) => (
                <Card key={g.id} className="overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={g.imageUrl}
                    alt={g.caption || section.title}
                    className="h-44 w-full object-cover"
                  />
                  {g.caption ? (
                    <CardContent className="p-3 text-xs text-slate-600">
                      {g.caption}
                    </CardContent>
                  ) : null}
                </Card>
              ))}
            </div>
          )}
        </section>
      );

    case "contact_section":
      return (
        <section key={section.id} id="contact">
          <Card>
            <CardHeader>
              {section.badgeText ? (
                <Badge className="w-fit">{section.badgeText}</Badge>
              ) : null}
              <CardTitle>{section.title}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm text-slate-700 sm:grid-cols-3">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">Address</p>
                  <p>{branding.contact.address || "Campus Address"}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">Phone</p>
                  <p>{branding.contact.phone || "+91 00000 00000"}</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                <div>
                  <p className="text-xs font-semibold text-slate-500">Email</p>
                  <p>{branding.contact.email || "admissions@institute.local"}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </section>
      );
  }
}

export function InstitutePublicSite({
  payload,
}: {
  payload: PublicInstitutePayload;
}) {
  const { branding, sections } = payload;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            {branding.logoPath && branding.logoPath !== "/icon.svg" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={branding.logoPath}
                alt={branding.instituteName}
                className="h-9 w-9 shrink-0 rounded-lg object-contain"
              />
            ) : (
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: branding.primaryColor }}
              >
                <GraduationCap className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {branding.instituteName}
              </p>
              {branding.headerTagline ? (
                <p className="hidden truncate text-[11px] text-slate-500 sm:block">
                  {branding.headerTagline}
                </p>
              ) : null}
            </div>
          </Link>

          <nav className="hidden items-center gap-4 text-xs font-medium text-slate-700 lg:flex">
            <a href="#courses" className="hover:text-blue-700">
              Courses
            </a>
            <a href="#faculty" className="hover:text-blue-700">
              Faculty
            </a>
            <a href="#results" className="hover:text-blue-700">
              Results
            </a>
            <a href="#enquiry" className="hover:text-blue-700">
              Admission Enquiry
            </a>
            <a href="#contact" className="hover:text-blue-700">
              Contact
            </a>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <LocaleSwitcher />
            <Link
              href="/login/otp?role=student"
              style={{ backgroundColor: branding.primaryColor }}
              className="inline-flex min-h-10 items-center rounded-lg px-3 text-xs font-semibold text-white hover:opacity-95 sm:text-sm"
            >
              Student Login
            </Link>
            <Link
              href="/login/otp?role=parent"
              className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 sm:text-sm"
            >
              Parent Login
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-10 px-3 py-6 sm:px-6 sm:py-10">
        {!payload.supabaseConfigured ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <strong>Institute Setup Mode:</strong> Displaying default branding from{" "}
            <code>config/institute.config.json</code>. Connect Supabase credentials in{" "}
            <code>.env.local</code> to load dynamic CMS sections, faculty, toppers, and save enquiries.
          </div>
        ) : null}

        {sections.map((section) => renderSection(section, payload))}
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-3 py-6 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-semibold text-slate-900">
              {branding.instituteName}
            </p>
            <p className="mt-0.5">{branding.footerText}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {branding.socialLinks.youtube ? (
              <a
                href={branding.socialLinks.youtube}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                YouTube
              </a>
            ) : null}
            {branding.socialLinks.instagram ? (
              <a
                href={branding.socialLinks.instagram}
                target="_blank"
                rel="noreferrer"
                className="hover:underline"
              >
                Instagram
              </a>
            ) : null}
            <Link
              href="/login/staff"
              className="text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
            >
              Management &amp; Faculty Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
