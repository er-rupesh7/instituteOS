import type { NextRequest } from "next/server";
import { manualPaymentSubmitSchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { getActivePaymentProvider } from "@/lib/payments/provider";
import { recordAuditLog } from "@/lib/security/audit";
import { checkRateLimit } from "@/lib/security/rate-limit";

async function getAuthorizedStudentIdsForActor(
  organizationId: string,
  userId: string,
  role: string,
): Promise<string[] | "ALL"> {
  if (role === "owner" || role === "admin" || role === "counsellor") {
    return "ALL";
  }

  const admin = createSupabaseAdminClient();
  const ids = new Set<string>();

  if (role === "student") {
    const { data: ownStudents } = await admin
      .from("students")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("user_id", userId);
    for (const s of ownStudents ?? []) ids.add(s.id);
  }

  if (role === "parent") {
    const { data: links } = await admin
      .from("student_guardians")
      .select("student_id, guardians!inner(user_id)")
      .eq("organization_id", organizationId)
      .eq("guardians.user_id", userId);
    for (const l of links ?? []) ids.add(l.student_id);
  }

  return Array.from(ids);
}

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
    const allowedStudents = await getAuthorizedStudentIdsForActor(
      ctx.organizationId,
      ctx.userId,
      ctx.role,
    );

    if (Array.isArray(allowedStudents) && allowedStudents.length === 0) {
      return apiSuccess({ payments: [] });
    }

    const admin = createSupabaseAdminClient();
    const statusFilter = request.nextUrl.searchParams.get("status");

    let query = admin
      .from("fee_payments")
      .select(
        "id, invoice_id, student_id, amount_inr, payment_method, provider_code, utr_reference, payment_date, proof_storage_path, status, rejection_reason, notes, submitted_at, verified_at, students(full_name, admission_no), fee_invoices(invoice_number, title, net_amount_inr, paid_amount_inr, status)",
      )
      .eq("organization_id", ctx.organizationId)
      .order("submitted_at", { ascending: false })
      .limit(100);

    if (Array.isArray(allowedStudents)) {
      query = query.in("student_id", allowedStudents);
    }

    if (statusFilter) {
      query = query.eq("status", statusFilter);
    }

    const { data, error } = await query;
    if (error) {
      return apiError(
        "PAYMENTS_FETCH_FAILED",
        "Failed to load payment history",
        500,
      );
    }

    return apiSuccess({ payments: data ?? [] });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error loading payments", 500);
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
    const ctx = await resolveTenantContext(request, "payments:submit");
    const rl = checkRateLimit(
      `manual-pay:${ctx.organizationId}:${ctx.userId}`,
      15,
      10 * 60_000,
    );
    if (!rl.allowed) {
      return apiError(
        "RATE_LIMITED",
        "Too many payment submissions. Please wait before retrying.",
        429,
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = manualPaymentSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid payment submission",
        400,
        parsed.error.flatten(),
      );
    }

    const payload = parsed.data;
    const admin = createSupabaseAdminClient();

    // Load invoice strictly within resolved tenant
    const { data: invoice } = await admin
      .from("fee_invoices")
      .select("id, student_id, net_amount_inr, paid_amount_inr, status")
      .eq("id", payload.invoiceId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (!invoice) {
      return apiError(
        "INVOICE_NOT_FOUND",
        "Invoice not found for your institute",
        404,
      );
    }

    // Verify ownership (student self, linked parent, or authorized staff)
    const allowedStudents = await getAuthorizedStudentIdsForActor(
      ctx.organizationId,
      ctx.userId,
      ctx.role,
    );
    if (
      Array.isArray(allowedStudents) &&
      !allowedStudents.includes(invoice.student_id)
    ) {
      return apiError(
        "FORBIDDEN",
        "You can only submit payments for your own or linked child's invoices",
        403,
      );
    }

    // Check institute payment settings (accepted methods & proof requirement)
    const { data: settings } = await admin
      .from("institute_payment_settings")
      .select("accepted_methods, require_payment_proof, is_active")
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (settings && !settings.is_active) {
      return apiError(
        "MANUAL_PAYMENTS_DISABLED",
        "Manual fee submissions are currently paused by the institute",
        403,
      );
    }

    if (
      settings?.accepted_methods &&
      !settings.accepted_methods.includes(payload.paymentMethod)
    ) {
      return apiError(
        "METHOD_NOT_ACCEPTED",
        `Payment method '${payload.paymentMethod}' is not enabled by this institute`,
        400,
      );
    }

    if (settings?.require_payment_proof && !payload.proofStoragePath) {
      return apiError(
        "PAYMENT_PROOF_REQUIRED",
        "Uploading payment screenshot/receipt is required by this institute",
        400,
      );
    }

    if (
      payload.proofStoragePath &&
      !payload.proofStoragePath.startsWith(`${ctx.organizationId}/`)
    ) {
      return apiError(
        "TENANT_MISMATCH",
        "Invalid payment proof storage path",
        403,
      );
    }

    // Idempotency replay guard
    if (payload.idempotencyKey) {
      const { data: existingIdem } = await admin
        .from("fee_payments")
        .select("id, status, amount_inr, utr_reference")
        .eq("organization_id", ctx.organizationId)
        .eq("idempotency_key", payload.idempotencyKey)
        .maybeSingle();

      if (existingIdem) {
        return apiSuccess({
          idempotentReplay: true,
          payment: existingIdem,
        });
      }
    }

    // Duplicate UTR check within organization
    if (payload.utrReference) {
      const normalizedUtr = payload.utrReference.trim().toLowerCase();
      const { data: existingUtr } = await admin
        .from("fee_payments")
        .select("id, status")
        .eq("organization_id", ctx.organizationId)
        .ilike("utr_reference", normalizedUtr)
        .in("status", ["pending_verification", "received", "captured"])
        .maybeSingle();

      if (existingUtr) {
        return apiError(
          "DUPLICATE_UTR",
          "This UTR / transaction reference has already been submitted",
          409,
        );
      }
    }

    const provider = getActivePaymentProvider();
    const prep = provider.prepareSubmission({
      organizationId: ctx.organizationId,
      invoiceId: invoice.id,
      studentId: invoice.student_id,
      submittedByUserId: ctx.userId,
      amountInr: payload.amountInr,
      paymentMethod: payload.paymentMethod,
      utrReference: payload.utrReference || null,
      paymentDate: payload.paymentDate,
      proofStoragePath: payload.proofStoragePath || null,
      notes: payload.notes || null,
      idempotencyKey: payload.idempotencyKey || null,
    });

    // IMPORTANT: Always created as `pending_verification`, NEVER `received`.
    const { data: payment, error: insertErr } = await admin
      .from("fee_payments")
      .insert({
        organization_id: ctx.organizationId,
        invoice_id: invoice.id,
        student_id: invoice.student_id,
        amount_inr: payload.amountInr,
        payment_method: payload.paymentMethod,
        provider_code: prep.providerCode,
        utr_reference: payload.utrReference || null,
        payment_date: payload.paymentDate,
        proof_storage_path: payload.proofStoragePath || null,
        notes: payload.notes || null,
        idempotency_key: payload.idempotencyKey || null,
        submitted_by: ctx.userId,
        status: prep.initialStatus,
      })
      .select(
        "id, invoice_id, amount_inr, payment_method, utr_reference, payment_date, status, submitted_at",
      )
      .single();

    if (insertErr || !payment) {
      return apiError(
        "PAYMENT_SUBMIT_FAILED",
        "Unable to submit payment for verification",
        500,
      );
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: "fee_payment.submitted_manual",
      entityType: "fee_payment",
      entityId: payment.id,
      after: {
        invoiceId: invoice.id,
        amountInr: payload.amountInr,
        paymentMethod: payload.paymentMethod,
        utrReference: payload.utrReference,
        status: "pending_verification",
      },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ payment }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError(
      "INTERNAL_ERROR",
      "Unexpected error submitting manual payment",
      500,
    );
  }
}
