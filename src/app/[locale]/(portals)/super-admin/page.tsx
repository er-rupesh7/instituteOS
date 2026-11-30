import { Building2, CreditCard, ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/layouts/PortalShell";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const SUPER_NAV = [
  { href: "/super-admin", label: "Tenants", icon: <Building2 className="h-4 w-4" /> },
  { href: "/super-admin#plans", label: "SaaS Plans", icon: <CreditCard className="h-4 w-4" /> },
  { href: "/super-admin#audit", label: "Compliance & Audit", icon: <ShieldCheck className="h-4 w-4" /> },
] as const;

export default function SuperAdminPage() {
  return (
    <PortalShell
      portalTitle="CoachHub Super Admin"
      portalSubtitle="Platform Tenants • SaaS Subscriptions • Compliance"
      variant="sidebar"
      navItems={SUPER_NAV}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Tenant Lifecycle</CardTitle>
            <CardDescription>
              Provision coaching institutes, manage custom domains, and suspend/reactivate tenants via{" "}
              <code>organizations</code> &amp; <code>platform_admins</code>.
            </CardDescription>
          </CardHeader>
        </Card>

        <Card id="plans">
          <CardHeader>
            <CardTitle>SaaS Plans & Quotas</CardTitle>
            <CardDescription>
              Seeded plans: Starter (200 students), Growth (1,000 students + proctoring), Pro (5,000 students + multi-branch).
            </CardDescription>
          </CardHeader>
        </Card>

        <Card id="audit">
          <CardHeader>
            <CardTitle>Platform Audit Logs</CardTitle>
            <CardDescription>
              Append-only <code>audit_logs</code> capture onboarding, consent, proctoring decisions, scholarship overrides, and payment webhooks.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </PortalShell>
  );
}
