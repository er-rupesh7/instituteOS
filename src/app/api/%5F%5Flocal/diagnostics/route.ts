import { NextResponse } from "next/server";
import {
  collectLocalDiagnostics,
  isLocalDiagnosticsAllowed,
} from "@/lib/diagnostics/collector";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isLocalDiagnosticsAllowed()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const snapshot = await collectLocalDiagnostics();
  return NextResponse.json(
    {
      success: true,
      data: snapshot,
    },
    { status: 200 },
  );
}
