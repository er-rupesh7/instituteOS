import {
  BookOpen,
  CalendarCheck,
  FilePlus2,
  HeartHandshake,
  LayoutDashboard,
} from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { validateEnvironment } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";

const TEACHER_NAV = [
  { href: "/teacher", label: "Teacher Home", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/teacher#questions", label: "Question Bank", icon: <BookOpen className="h-4 w-4" /> },
  { href: "/teacher#tests", label: "Test Builder", icon: <FilePlus2 className="h-4 w-4" /> },
  { href: "/teacher#attendance", label: "Attendance & DPPs", icon: <CalendarCheck className="h-4 w-4" /> },
  { href: "/teacher#remedial", label: "Remedial Mentoring", icon: <HeartHandshake className="h-4 w-4" /> },
] as const;

export default async function TeacherPortalPage() {
  const env = validateEnvironment();
  let signedInEmail: string | null = null;

  if (env.supabaseServerReady) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    signedInEmail = user?.email ?? null;
  }

  return (
    <PortalShell
      portalTitle="Faculty Workspace"
      portalSubtitle="Question Bank • Tests • DPPs • Attendance"
      variant="sidebar"
      tone="teacher"
      navItems={TEACHER_NAV}
    >
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Teacher Academic Hub</CardTitle>
              <Badge variant={signedInEmail ? "success" : "neutral"}>
                {signedInEmail ? `Signed in: ${signedInEmail}` : "Phase 3 Interactive UI Scheduled"}
              </Badge>
            </div>
            <CardDescription>
              {!env.supabaseServerReady
                ? "Connect Supabase in .env.local to store subjects, questions, tests, DPPs, and batch attendance."
                : signedInEmail
                  ? "Backend APIs for Question Bank, Tests, Attendance, and DPPs are active. Interactive faculty forms will be enabled in Phase 3."
                  : "Sign in with your institute faculty account to access your batches and teaching tools."}
            </CardDescription>
          </CardHeader>
          {!signedInEmail ? (
            <CardContent>
              <Link
                href="/login/staff"
                className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800"
              >
                Faculty Sign In
              </Link>
            </CardContent>
          ) : null}
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card id="questions">
            <CardHeader>
              <CardTitle>Question Bank &amp; Answer Key Isolation</CardTitle>
              <CardDescription>
                Author single-choice, multi-correct, numerical, and integer questions via{" "}
                <code>POST /api/v1/questions</code>. Correct answers are stored in{" "}
                <code>question_answer_keys</code> with staff-only RLS.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card id="tests">
            <CardHeader>
              <CardTitle>Test Blueprints &amp; Proctoring</CardTitle>
              <CardDescription>
                Configure duration, question/option shuffle, camera intervals, and tab-switch thresholds via{" "}
                <code>POST /api/v1/tests</code>.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card id="attendance">
            <CardHeader>
              <CardTitle>Batch Attendance &amp; DPP Generator</CardTitle>
              <CardDescription>
                Mark daily batch attendance (<code>POST /api/v1/attendance</code>) and publish level-targeted DPPs (<code>POST /api/v1/dpps</code>).
              </CardDescription>
            </CardHeader>
          </Card>

          <Card id="remedial">
            <CardHeader>
              <CardTitle>Weak-Topic &amp; Remedial Mentoring</CardTitle>
              <CardDescription>
                Students scoring below org accuracy thresholds on a topic are flagged in{" "}
                <code>student_weak_topics</code> for targeted remedial plans and retests.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    </PortalShell>
  );
}
