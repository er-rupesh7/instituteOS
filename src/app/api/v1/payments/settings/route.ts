import type { NextRequest } from "next/server";
import { institutePaymentSettingsSchema } from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { recordAuditLog } from "@/lib/security/audit";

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

    const { data: settings, error } = await admin
      .from("institute_payment_settings")
      .select(
        "organization_id, upi_id, account_holder_name, bank_account_number, ifsc_code, bank_name, upi_qr_storage_path, payment_instructions, accepted_methods, require_payment_proof, is_active, updated_at",
      )
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (error) {
      return apiError(
        "PAYMENT_SETTINGS_FETCH_FAILED",
        "Unable to fetch institute payment settings",
        500,
      );
    }

    return apiSuccess({ settings: settings ?? null });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error loading settings", 500);
  }
}

export async function PUT(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    const ctx = await resolveTenantContext(request, "payments:settings");
    const body = await request.json().catch(() => null);
    const parsed = institutePaymentSettingsSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid institute payment settings",
        400,
        parsed.error.flatten(),
      );
    }

    const payload = parsed.data;
    const admin = createSupabaseAdminClient();

    const { data: saved, error } = await admin
      .from("institute_payment_settings")
      .upsert({
        organization_id: ctx.organizationId,
        upi_id: payload.upiId || null,
        account_holder_name: payload.accountHolderName,
        bank_account_number: payload.bankAccountNumber || null,
        ifsc_code: payload.ifscCode || null,
        bank_name: payload.bankName || null,
        upi_qr_storage_path: payload.upiQrStoragePath || null,
        payment_instructions: payload.paymentInstructions,
        accepted_methods: payload.acceptedMethods,
        require_payment_proof: payload.requirePaymentProof,
        is_active: payload.isActive,
        updated_by: ctx.userId,
      })
      .select("*")
      .single();

    if (error || !saved) {
      return apiError(
        "PAYMENT_SETTINGS_SAVE_FAILED",
        "Could not save payment settings",
        500,
      );
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: "payment_settings.updated",
      entityType: "institute_payment_settings",
      entityId: ctx.organizationId,
      after: {
        upiId: payload.upiId,
        acceptedMethods: payload.acceptedMethods,
        requirePaymentProof: payload.requirePaymentProof,
      },
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ settings: saved });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error saving settings", 500);
  }
}
