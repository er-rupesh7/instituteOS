import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { recordAuditLog } from "@/lib/security/audit";

const createInvoiceSchema = z.object({
  studentId: z.string().uuid(),
  title: z.string().trim().min(2).max(160).default("Course Fee Invoice"),
  feePlanId: z.string().uuid().optional(),
  scholarshipAwardId: z.string().uuid().optional(),
  grossAmountInr: z.number().min(0).max(10_000_000),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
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
      .from("fee_invoices")
      .select(
        "id, invoice_number, title, student_id, gross_amount_inr, discount_amount_inr, net_amount_inr, paid_amount_inr, due_date, status, created_at, students!inner(full_name, admission_no, user_id)",
      )
      .eq("organization_id", ctx.organizationId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (ctx.role === "student") {
      query = query.eq("students.user_id", ctx.userId);
    } else if (ctx.role === "parent") {
      const { data: links } = await admin
        .from("student_guardians")
        .select("student_id, guardians!inner(user_id)")
        .eq("organization_id", ctx.organizationId)
        .eq("guardians.user_id", ctx.userId);

      const childIds = (links ?? []).map((l) => l.student_id);
      if (childIds.length === 0) {
        return apiSuccess({ invoices: [] });
      }
      query = query.in("student_id", childIds);
    }

    const { data, error } = await query;
    if (error) {
      return apiError("INVOICES_FETCH_FAILED", "Failed to load invoices", 500);
    }

    return apiSuccess({ invoices: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error loading invoices", 500);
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
    const ctx = await resolveTenantContext(request, "fees:manage");
    const body = await request.json().catch(() => null);
    const parsed = createInvoiceSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid invoice payload", 400);
    }

    const {
      studentId,
      title,
      feePlanId,
      scholarshipAwardId,
      grossAmountInr,
      dueDate,
    } = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: student } = await admin
      .from("students")
      .select("id")
      .eq("id", studentId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (!student) {
      return apiError("STUDENT_NOT_FOUND", "Student not found in institute", 404);
    }

    let discountAmount = 0;
    if (scholarshipAwardId) {
      const { data: award } = await admin
        .from("scholarship_awards")
        .select("approved_percent, status")
        .eq("id", scholarshipAwardId)
        .eq("organization_id", ctx.organizationId)
        .eq("student_id", studentId)
        .maybeSingle();

      if (
        award &&
        (award.status === "approved" || award.status === "adjusted") &&
        typeof award.approved_percent === "number"
      ) {
        discountAmount =
          Math.round(grossAmountInr * (award.approved_percent / 100) * 100) /
          100;
      }
    }

    const netAmount = Math.max(
      0,
      Math.round((grossAmountInr - discountAmount) * 100) / 100,
    );
    const invoiceNumber = `INV-${Date.now().toString(36).toUpperCase()}`;

    const { data: invoice, error } = await admin
      .from("fee_invoices")
      .insert({
        organization_id: ctx.organizationId,
        student_id: studentId,
        invoice_number: invoiceNumber,
        title,
        fee_plan_id: feePlanId ?? null,
        scholarship_award_id: scholarshipAwardId ?? null,
        gross_amount_inr: grossAmountInr,
        discount_amount_inr: discountAmount,
        net_amount_inr: netAmount,
        due_date: dueDate,
        status: netAmount === 0 ? "waived" : "pending",
      })
      .select(
        "id, invoice_number, title, gross_amount_inr, discount_amount_inr, net_amount_inr, paid_amount_inr, status",
      )
      .single();

    if (error || !invoice) {
      return apiError("INVOICE_CREATE_FAILED", "Could not create invoice", 500);
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: "fee_invoice.created",
      entityType: "fee_invoice",
      entityId: invoice.id,
      after: invoice,
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ invoice }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error creating invoice", 500);
  }
}
