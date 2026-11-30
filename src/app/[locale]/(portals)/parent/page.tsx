import { CalendarCheck, CreditCard, FileCheck2, Home } from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "@/i18n/navigation";

const PARENT_NAV = [
  { href: "/parent", label: "Summary", icon: <Home className="h-4 w-4" /> },
  { href: "/parent#consent", label: "Consent", icon: <FileCheck2 className="h-4 w-4" /> },
  { href: "/parent#attendance", label: "Attendance", icon: <CalendarCheck className="h-4 w-4" /> },
  { href: "/parent#fees", label: "Fees", icon: <CreditCard className="h-4 w-4" /> },
] as const;

export default function ParentPortalPage() {
  return (
    <PortalShell
      portalTitle="Parent Portal"
      portalSubtitle="Guardian Consent • Progress Reports • Fees"
      variant="bottom-nav"
      navItems={PARENT_NAV}
    >
      <div className="space-y-4">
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

        <div className="grid gap-4 sm:grid-cols-2">
          <Card id="attendance">
            <CardHeader>
              <CardTitle>Attendance & Academic Reports</CardTitle>
              <CardDescription>
                View daily batch attendance alerts, evaluated test percentiles, level placement, and remedial progress.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card id="fees">
            <CardHeader>
              <CardTitle>Fee Ledger & Verified Receipts</CardTitle>
              <CardDescription>
                Track approved scholarship deductions, installment schedules, and verified Razorpay/UPI payment receipts.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </div>
    </PortalShell>
  );
}
