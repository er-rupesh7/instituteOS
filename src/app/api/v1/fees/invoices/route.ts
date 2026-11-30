import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const createInvoiceSchema = z.object({
  studentId: z.string().uuid(),
  feePlanId: z.string().uuid().optional(),
  scholarshipAwardId: z.string().uuid().optional(),
  grossAmountInr: z.number().min(0),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await resolveTenantContext(request, "fees:manage");
    const body = await request.json().catch(() => null);
    const parsed = createInvoiceSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid invoice payload", 400);
    }

    const { studentId, feePlanId, scholarshipAwardId, grossAmountInr, dueDate } =
      parsed.data;
    const admin = createSupabaseAdminClient();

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

    const netAmount = Math.max(0, Math.round((grossAmountInr - discountAmount) * 100) / 100);

    const { data: invoice, error } = await admin
      .from("fee_invoices")
      .insert({
        organization_id: ctx.organizationId,
        student_id: studentId,
        fee_plan_id: feePlanId ?? null,
        scholarship_award_id: scholarshipAwardId ?? null,
        gross_amount_inr: grossAmountInr,
        discount_amount_inr: discountAmount,
        net_amount_inr: netAmount,
        due_date: dueDate,
        status: netAmount === 0 ? "waived" : "pending",
      })
      .select("id, gross_amount_inr, discount_amount_inr, net_amount_inr, status")
      .single();

    if (error || !invoice) {
      return apiError("INVOICE_CREATE_FAILED", "Could not create invoice", 500);
    }

    return apiSuccess({ invoice }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error creating invoice", 500);
  }
}
