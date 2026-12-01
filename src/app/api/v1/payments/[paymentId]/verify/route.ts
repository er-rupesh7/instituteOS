import type { NextRequest } from "next/server";
import { manualPaymentVerifySchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import {
  canVerifyManualPayment,
  computeInvoiceBalance,
  transitionManualPaymentVerification,
  type FeePaymentStatus,
} from "@/lib/payments/ledger";
import { recordAuditLog } from "@/lib/security/audit";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ paymentId: string }> },
) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    const ctx = await resolveTenantContext(request, "payments:verify");
    if (!canVerifyManualPayment(ctx.role)) {
      return apiError(
        "FORBIDDEN",
        "Only authorized institute administrators can verify payments",
        403,
      );
    }

    const { paymentId } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = manualPaymentVerifySchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid verification payload",
        400,
        parsed.error.flatten(),
      );
    }

    const { decision, reason } = parsed.data;
    const admin = createSupabaseAdminClient();

    // Load payment strictly within admin's resolved organization
    const { data: payment } = await admin
      .from("fee_payments")
      .select("id, organization_id, invoice_id, student_id, amount_inr, status")
      .eq("id", paymentId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (!payment) {
      return apiError(
        "PAYMENT_NOT_FOUND",
        "Payment transaction not found in your institute",
        404,
      );
    }

    const transition = transitionManualPaymentVerification(
      payment.status as FeePaymentStatus,
      decision,
    );
    if (!transition.allowed || !transition.nextStatus) {
      return apiError(
        transition.errorCode ?? "INVALID_STATE",
        transition.errorMessage ?? "Payment cannot be verified again",
        409,
      );
    }

    const verifiedAt = new Date().toISOString();

    // Atomic conditional update prevents concurrent duplicate approvals
    const { data: updatedPayment, error: updateErr } = await admin
      .from("fee_payments")
      .update({
        status: transition.nextStatus,
        verified_by: ctx.userId,
        verified_at: verifiedAt,
        rejection_reason: decision === "reject" ? reason || "Rejected by admin" : null,
      })
      .eq("id", paymentId)
      .eq("organization_id", ctx.organizationId)
      .eq("status", "pending_verification")
      .select("id, invoice_id, status, amount_inr, verified_at, rejection_reason")
      .maybeSingle();

    if (updateErr || !updatedPayment) {
      return apiError(
        "CONCURRENT_MODIFICATION",
        "Payment was already verified by another action",
        409,
      );
    }

    // Recompute invoice balance from all verified received/captured payments
    const { data: invoice } = await admin
      .from("fee_invoices")
      .select("id, net_amount_inr, paid_amount_inr, status")
      .eq("id", payment.invoice_id)
      .eq("organization_id", ctx.organizationId)
      .single();

    let updatedInvoiceSummary = null;
    if (invoice) {
      const { data: receivedRows } = await admin
        .from("fee_payments")
        .select("amount_inr")
        .eq("organization_id", ctx.organizationId)
        .eq("invoice_id", invoice.id)
        .in("status", ["received", "captured"]);

      const balance = computeInvoiceBalance(
        Number(invoice.net_amount_inr),
        (receivedRows ?? []).map((r) => Number(r.amount_inr)),
      );

      await admin
        .from("fee_invoices")
        .update({
          paid_amount_inr: balance.totalReceivedInr,
          status: balance.nextStatus,
        })
        .eq("id", invoice.id)
        .eq("organization_id", ctx.organizationId);

      updatedInvoiceSummary = balance;
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action:
        decision === "approve"
          ? "fee_payment.approved"
          : "fee_payment.rejected",
      entityType: "fee_payment",
      entityId: paymentId,
      before: { status: payment.status },
      after: {
        status: transition.nextStatus,
        reason: reason || null,
        invoiceBalance: updatedInvoiceSummary,
      },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({
      payment: updatedPayment,
      invoiceBalance: updatedInvoiceSummary,
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError(
      "INTERNAL_ERROR",
      "Unexpected error verifying manual payment",
      500,
    );
  }
}
