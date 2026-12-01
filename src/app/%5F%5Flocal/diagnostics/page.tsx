import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  collectLocalDiagnostics,
  isLocalDiagnosticsAllowed,
} from "@/lib/diagnostics/collector";
import { DiagnosticsDashboardClient } from "@/components/diagnostics/DiagnosticsDashboardClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Local Developer Control Center",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function LocalDiagnosticsPage() {
  if (!isLocalDiagnosticsAllowed()) {
    notFound();
  }

  const snapshot = await collectLocalDiagnostics();
  return <DiagnosticsDashboardClient initialSnapshot={snapshot} />;
}
