"use client";

import { useState } from "react";
import { Building2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export interface SuperAdminInstituteRow {
  id: string;
  name: string;
  slug: string;
  status: "active" | "suspended";
  stats: {
    studentsCount: number;
    teachersCount: number;
    staffCount: number;
    parentsCount: number;
    verifiedRevenueInr: number;
    pendingVerificationCount: number;
  };
  subscription: {
    status: string;
    saas_plans?: { code: string; name: string } | null;
  } | null;
}

export interface SuperAdminSummary {
  totalInstitutes: number;
  activeInstitutes: number;
  suspendedInstitutes: number;
  students: number;
  teachers: number;
  staff: number;
  parents: number;
  monthlyRecurringRevenueInr: number;
  totalVerifiedFeeVolumeInr: number;
}

export function SuperAdminDashboardClient({
  summary,
  initialInstitutes,
  auditLogs,
}: {
  summary: SuperAdminSummary;
  initialInstitutes: SuperAdminInstituteRow[];
  auditLogs: {
    id: string;
    actor_role: string;
    action: string;
    entity_type: string;
    created_at: string;
  }[];
}) {
  const [institutes, setInstitutes] = useState(initialInstitutes);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [planCode, setPlanCode] = useState("starter");
  const [msg, setMsg] = useState<string | null>(null);

  async function createInstitute(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/v1/super-admin/institutes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, slug, planCode }),
    });
    const json = (await res.json()) as {
      success: boolean;
      data?: { institute: { id: string; name: string; slug: string; status: "active" | "suspended" } };
      error?: { message: string };
    };
    if (!res.ok || !json.success || !json.data) {
      setMsg(json.error?.message ?? "Failed to create institute");
      return;
    }

    setInstitutes((prev) => [
      {
        ...json.data!.institute,
        stats: {
          studentsCount: 0,
          teachersCount: 0,
          staffCount: 0,
          parentsCount: 0,
          verifiedRevenueInr: 0,
          pendingVerificationCount: 0,
        },
        subscription: { status: "trialing", saas_plans: { code: planCode, name: planCode } },
      },
      ...prev,
    ]);
    setName("");
    setSlug("");
    setMsg("Institute created and audit-logged.");
  }

  async function toggleStatus(orgId: string, nextStatus: "active" | "suspended") {
    const res = await fetch("/api/v1/super-admin/institutes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ organizationId: orgId, status: nextStatus }),
    });
    if (res.ok) {
      setInstitutes((prev) =>
        prev.map((i) => (i.id === orgId ? { ...i, status: nextStatus } : i)),
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Institutes (Active / Suspended)</CardDescription>
            <CardTitle className="text-2xl">
              {summary.totalInstitutes} ({summary.activeInstitutes}/
              {summary.suspendedInstitutes})
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Platform Users (Students / Teachers)</CardDescription>
            <CardTitle className="text-2xl">
              {summary.students} / {summary.teachers}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>SaaS Monthly Recurring Revenue</CardDescription>
            <CardTitle className="text-2xl">
              ₹{summary.monthlyRecurringRevenueInr.toLocaleString("en-IN")}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Verified Institute Fee Volume</CardDescription>
            <CardTitle className="text-2xl">
              ₹{summary.totalVerifiedFeeVolumeInr.toLocaleString("en-IN")}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="h-5 w-5 text-blue-700" />
            Provision New Institute
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={createInstitute} className="grid gap-3 sm:grid-cols-4">
            <Input
              placeholder="Institute Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              placeholder="slug-name"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
            />
            <select
              className="flex min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm"
              value={planCode}
              onChange={(e) => setPlanCode(e.target.value)}
            >
              <option value="starter">Starter</option>
              <option value="growth">Growth</option>
              <option value="pro">Enterprise Pro</option>
            </select>
            <Button type="submit">Create Institute</Button>
          </form>
          {msg ? <p className="mt-2 text-xs text-blue-700">{msg}</p> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Registered Institutes</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Institute</th>
                  <th className="py-2 pr-4">Students</th>
                  <th className="py-2 pr-4">Verified Fees</th>
                  <th className="py-2 pr-4">Plan</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {institutes.map((inst) => (
                  <tr key={inst.id}>
                    <td className="py-2.5 pr-4">
                      <p className="font-semibold">{inst.name}</p>
                      <p className="text-xs text-slate-500">/{inst.slug}</p>
                    </td>
                    <td className="py-2.5 pr-4">{inst.stats.studentsCount}</td>
                    <td className="py-2.5 pr-4">
                      ₹{inst.stats.verifiedRevenueInr.toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 pr-4 text-xs">
                      {inst.subscription?.saas_plans?.name ?? "Starter"}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge
                        variant={inst.status === "active" ? "success" : "danger"}
                      >
                        {inst.status}
                      </Badge>
                    </td>
                    <td className="py-2.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          void toggleStatus(
                            inst.id,
                            inst.status === "active" ? "suspended" : "active",
                          )
                        }
                      >
                        {inst.status === "active" ? "Suspend" : "Activate"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card id="audit">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldAlert className="h-5 w-5 text-amber-700" />
            Platform Security & Audit Trail
          </CardTitle>
        </CardHeader>
        <CardContent>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500">No audit events recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {auditLogs.slice(0, 15).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 bg-slate-50 px-3 py-2"
                >
                  <span>
                    <strong>{log.action}</strong> ({log.entity_type}) by{" "}
                    <code>{log.actor_role}</code>
                  </span>
                  <span className="text-slate-500">{log.created_at}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
