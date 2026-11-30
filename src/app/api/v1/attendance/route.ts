import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const markAttendanceSchema = z.object({
  batchId: z.string().uuid(),
  sessionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  records: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: z.enum(["present", "absent", "late", "excused"]),
        remarks: z.string().max(250).optional(),
      }),
    )
    .min(1)
    .max(500),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "attendance:mark");
    const body = await request.json().catch(() => null);
    const parsed = markAttendanceSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid attendance payload", 400);
    }

    const { batchId, sessionDate, records } = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: batch } = await admin
      .from("batches")
      .select("id")
      .eq("id", batchId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (!batch) {
      return apiError("BATCH_NOT_FOUND", "Batch not found in institute", 404);
    }

    const { data: session, error: sessErr } = await admin
      .from("attendance_sessions")
      .upsert(
        {
          organization_id: ctx.organizationId,
          batch_id: batchId,
          session_date: sessionDate,
          marked_by: ctx.userId,
        },
        { onConflict: "batch_id,session_date" },
      )
      .select("id")
      .single();

    if (sessErr || !session) {
      return apiError("ATTENDANCE_FAILED", "Could not save attendance session", 500);
    }

    const { error: recErr } = await admin.from("attendance_records").upsert(
      records.map((r) => ({
        organization_id: ctx.organizationId,
        session_id: session.id,
        student_id: r.studentId,
        status: r.status,
        remarks: r.remarks ?? null,
      })),
      { onConflict: "session_id,student_id" },
    );

    if (recErr) {
      return apiError("ATTENDANCE_RECORDS_FAILED", "Could not save records", 500);
    }

    return apiSuccess({ sessionId: session.id, markedCount: records.length }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error marking attendance", 500);
  }
}
