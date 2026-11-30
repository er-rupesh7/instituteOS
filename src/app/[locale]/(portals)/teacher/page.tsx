import {
  BookOpen,
  CalendarCheck,
  FilePlus2,
  HeartHandshake,
  LayoutDashboard,
} from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";

const TEACHER_NAV = [
  { href: "/teacher", label: "Teacher Home", icon: <LayoutDashboard className="h-4 w-4" /> },
  { href: "/teacher#questions", label: "Question Bank", icon: <BookOpen className="h-4 w-4" /> },
  { href: "/teacher#tests", label: "Test Builder", icon: <FilePlus2 className="h-4 w-4" /> },
  { href: "/teacher#attendance", label: "Attendance & DPPs", icon: <CalendarCheck className="h-4 w-4" /> },
  { href: "/teacher#remedial", label: "Remedial Mentoring", icon: <HeartHandshake className="h-4 w-4" /> },
] as const;

export default function TeacherPortalPage() {
  return (
    <PortalShell
      portalTitle="Teacher Workspace"
      portalSubtitle="Question Bank • Tests • DPPs • Attendance"
      variant="sidebar"
      navItems={TEACHER_NAV}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Card id="questions">
          <CardHeader>
            <CardTitle>Question Bank & Answer Key Isolation</CardTitle>
            <CardDescription>
              Author single-choice, multi-correct, numerical, and integer questions via{" "}
              <code>POST /api/v1/questions</code>. Correct answers are stored in{" "}
              <code>question_answer_keys</code> with staff-only RLS.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/login/staff"
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              Sign in as Teacher / Admin
            </Link>
          </CardContent>
        </Card>

        <Card id="tests">
          <CardHeader>
            <CardTitle>Test Blueprints & Proctoring</CardTitle>
            <CardDescription>
              Configure duration, question/option shuffle, camera intervals, and tab-switch thresholds via{" "}
              <code>POST /api/v1/tests</code>.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card id="attendance">
          <CardHeader>
            <CardTitle>Batch Attendance & DPP Generator</CardTitle>
            <CardDescription>
              Mark daily batch attendance (<code>POST /api/v1/attendance</code>) and publish level-targeted DPPs (<code>POST /api/v1/dpps</code>).
            </CardDescription>
          </CardHeader>
        </Card>

        <Card id="remedial">
          <CardHeader>
            <CardTitle>Weak-Topic & Remedial Mentoring</CardTitle>
            <CardDescription>
              Students scoring below org accuracy thresholds on a topic are flagged in{" "}
              <code>student_weak_topics</code> for targeted remedial plans and retests.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </PortalShell>
  );
}
