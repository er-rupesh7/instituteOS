import { BookOpenCheck, ClipboardList, Home, TrendingUp } from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";

const STUDENT_NAV = [
  { href: "/student", label: "Home", icon: <Home className="h-4 w-4" /> },
  { href: "/student#tests", label: "Tests", icon: <ClipboardList className="h-4 w-4" /> },
  { href: "/student#dpps", label: "DPPs", icon: <BookOpenCheck className="h-4 w-4" /> },
  { href: "/student#progress", label: "Progress", icon: <TrendingUp className="h-4 w-4" /> },
] as const;

export default function StudentPortalPage() {
  return (
    <PortalShell
      portalTitle="Student Portal"
      portalSubtitle="Tests • DPPs • Scorecards • Remedial Tasks"
      variant="bottom-nav"
      navItems={STUDENT_NAV}
    >
      <div className="space-y-4">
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
            <Link
              href="/login/otp"
              className="inline-flex min-h-11 items-center rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              Student Mobile OTP Sign In
            </Link>
            <Link
              href="/student/exam/demo-preview"
              className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Preview Exam Runner UI
            </Link>
          </CardContent>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card id="dpps">
            <CardHeader>
              <CardTitle>Daily Practice Problems (DPPs)</CardTitle>
              <CardDescription>
                Targeted practice sheets matched to your current batch level (A+ to D) and weak topics.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card id="progress">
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
