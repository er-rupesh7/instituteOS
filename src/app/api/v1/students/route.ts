import type { NextRequest } from "next/server";
import { z } from "zod";
import { indianPhoneSchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { recordAuditLog } from "@/lib/security/audit";

const createStudentSchema = z.object({
  fullName: z.string().trim().min(2).max(140),
  phone: indianPhoneSchema,
  targetExam: z.string().trim().min(2).max(80).default("NEET / JEE"),
  isMinor: z.boolean().default(true),
  admissionNo: z.string().trim().max(40).optional(),
  status: z.enum(["prospect", "enrolled", "inactive"]).default("enrolled"),
});

export async function GET(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    const ctx = await resolveTenantContext(request);
    const admin = createSupabaseAdminClient();

    let query = admin
      .from("students")
      .select(
        "id, admission_no, full_name, phone, target_exam, current_level, status, is_minor, created_at",
      )
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (ctx.role === "student") {
      query = query.eq("user_id", ctx.userId);
    } else if (ctx.role === "parent") {
      const { data: links } = await admin
        .from("student_guardians")
        .select("student_id, guardians!inner(user_id)")
        .eq("organization_id", ctx.organizationId)
        .eq("guardians.user_id", ctx.userId);
      const childIds = (links ?? []).map((l) => l.student_id);
      if (childIds.length === 0) return apiSuccess({ students: [] });
      query = query.in("id", childIds);
    }

    const { data, error } = await query;
    if (error) {
      return apiError("STUDENTS_FETCH_FAILED", "Failed to load students", 500);
    }

    return apiSuccess({ students: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error loading students", 500);
  }
}

export async function POST(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    const ctx = await resolveTenantContext(request, "crm:write");
    const body = await request.json().catch(() => null);
    const parsed = createStudentSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid student registration payload",
        400,
        parsed.error.flatten(),
      );
    }

    const p = parsed.data;
    const admin = createSupabaseAdminClient();
    const admissionNo =
      p.admissionNo || `ADM-${Date.now().toString(36).toUpperCase()}`;

    const { data: student, error } = await admin
      .from("students")
      .insert({
        organization_id: ctx.organizationId,
        full_name: p.fullName,
        phone: p.phone,
        target_exam: p.targetExam,
        is_minor: p.isMinor,
        admission_no: admissionNo,
        status: p.status,
      })
      .select("*")
      .single();

    if (error || !student) {
      return apiError("STUDENT_CREATE_FAILED", "Could not register student", 500);
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: "student.registered",
      entityType: "student",
      entityId: student.id,
      after: { fullName: p.fullName, admissionNo, status: p.status },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ student }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error registering student", 500);
  }
}
