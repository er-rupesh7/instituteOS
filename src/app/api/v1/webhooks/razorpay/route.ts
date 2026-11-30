import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { verifyRazorpayWebhookSignature } from "@/lib/security/webhook";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/security/audit";

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return apiError(
      "WEBHOOK_NOT_CONFIGURED",
      "Payment webhook secret is not configured",
      503,
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
    return apiError("INVALID_SIGNATURE", "Invalid webhook signature", 401);
  }

  const event = JSON.parse(rawBody) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          amount?: number;
          notes?: { invoice_id?: string; organization_id?: string };
        };
      };
    };
  };

  const gatewayEventId =
    request.headers.get("x-razorpay-event-id") ??
    event.payload?.payment?.entity?.id;

  if (!gatewayEventId || event.event !== "payment.captured") {
    return apiSuccess({ ignored: true });
  }

  const entity = event.payload?.payment?.entity;
  const invoiceId = entity?.notes?.invoice_id;
  const organizationId = entity?.notes?.organization_id;

  if (!invoiceId || !organizationId || typeof entity?.amount !== "number") {
    return apiError("MALFORMED_WEBHOOK", "Missing invoice metadata", 400);
  }

  const admin = createSupabaseAdminClient();

  // Idempotency guard via unique gateway_event_id
  const { data: existing } = await admin
    .from("fee_payments")
    .select("id")
    .eq("gateway_event_id", gatewayEventId)
    .maybeSingle();

  if (existing) {
    return apiSuccess({ idempotentReplay: true, paymentId: existing.id });
  }

  const { data: invoice } = await admin
    .from("fee_invoices")
    .select("id, student_id, net_amount_inr, paid_amount_inr")
    .eq("id", invoiceId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!invoice) {
    return apiError("INVOICE_NOT_FOUND", "Invoice not found for tenant", 404);
  }

  const amountInr = Math.round((entity.amount / 100) * 100) / 100;

  const { data: payment, error: payErr } = await admin
    .from("fee_payments")
    .insert({
      organization_id: organizationId,
      invoice_id: invoice.id,
      student_id: invoice.student_id,
      amount_inr: amountInr,
      payment_method: "razorpay",
      gateway_payment_id: entity.id ?? null,
      gateway_event_id: gatewayEventId,
      status: "captured",
      verified_at: new Date().toISOString(),
    })
    .select("id")
    .single();

  if (payErr || !payment) {
    return apiError("PAYMENT_RECORD_FAILED", "Failed to record payment", 500);
  }

  const newPaid = Number(invoice.paid_amount_inr) + amountInr;
  const newStatus =
    newPaid >= Number(invoice.net_amount_inr) ? "paid" : "partial";

  await admin
    .from("fee_invoices")
    .update({
      paid_amount_inr: newPaid,
      status: newStatus,
    })
    .eq("id", invoice.id)
    .eq("organization_id", organizationId);

  await recordAuditLog({
    organizationId,
    actorUserId: null,
    actorRole: "system_webhook",
    action: "fee.payment_captured",
    entityType: "fee_payment",
    entityId: payment.id,
    after: { invoiceId, amountInr, newStatus },
  });

  return apiSuccess({ paymentId: payment.id, invoiceStatus: newStatus });
}
