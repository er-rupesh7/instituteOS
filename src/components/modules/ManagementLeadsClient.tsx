"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";

export interface ManagementLeadRow {
  id: string;
  full_name: string;
  guardian_name: string | null;
  phone: string;
  interested_course: string | null;
  stage: string;
  tracking_code: string | null;
}

const STAGES = [
  "new",
  "contacted",
  "test_scheduled",
  "test_taken",
  "offered",
  "enrolled",
  "lost",
] as const;

export function ManagementLeadsClient({
  initialLeads,
}: {
  initialLeads: ManagementLeadRow[];
}) {
  const [leads, setLeads] = useState(initialLeads);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function updateStage(leadId: string, stage: string) {
    setUpdatingId(leadId);
    setFeedback(null);
    try {
      const res = await fetch("/api/v1/crm/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, stage }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.success) {
        setFeedback(json.error?.message ?? "Failed to update lead stage");
        return;
      }
      setLeads((prev) =>
        prev.map((l) => (l.id === leadId ? { ...l, stage } : l)),
      );
      setFeedback(`Updated lead stage to '${stage}'.`);
    } finally {
      setUpdatingId(null);
    }
  }

  if (leads.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No admission enquiries received yet. Enquiries from the public website appear here automatically.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {feedback ? (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
          {feedback}
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 text-xs text-slate-500">
            <tr>
              <th className="py-2 pr-4">Ref</th>
              <th className="py-2 pr-4">Student</th>
              <th className="py-2 pr-4">Guardian</th>
              <th className="py-2 pr-4">Course</th>
              <th className="py-2 pr-4">Stage</th>
              <th className="py-2">Update</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {leads.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 pr-4 font-mono text-xs">
                  {l.tracking_code ?? "—"}
                </td>
                <td className="py-2.5 pr-4 font-medium text-slate-900">
                  {l.full_name}
                </td>
                <td className="py-2.5 pr-4 text-slate-600">
                  {l.guardian_name ?? "—"}
                </td>
                <td className="py-2.5 pr-4 text-slate-600">
                  {l.interested_course ?? "—"}
                </td>
                <td className="py-2.5 pr-4">
                  <Badge>{l.stage}</Badge>
                </td>
                <td className="py-2.5">
                  <select
                    aria-label={`Stage for ${l.full_name}`}
                    disabled={updatingId === l.id}
                    value={l.stage}
                    onChange={(e) => void updateStage(l.id, e.target.value)}
                    className="h-9 rounded-md border border-slate-300 bg-white px-2 text-xs"
                  >
                    {STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
