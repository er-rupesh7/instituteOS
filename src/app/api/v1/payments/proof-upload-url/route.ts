import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";

const proofUploadReqSchema = z.object({
  invoiceId: z.string().uuid(),
  fileExt: z.enum(["png", "jpg", "jpeg", "webp", "pdf"]).default("png"),
});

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
    const body = await request.json().catch(() => null);
    const parsed = proofUploadReqSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid proof upload request", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data: invoice } = await admin
      .from("fee_invoices")
      .select("id")
      .eq("id", parsed.data.invoiceId)
      .eq("organization_id", ctx.organizationId)
      .maybeSingle();

    if (!invoice) {
      return apiError("INVOICE_NOT_FOUND", "Invoice not found", 404);
    }

    const storagePath = `${ctx.organizationId}/${invoice.id}/${ctx.userId}_${Date.now()}.${parsed.data.fileExt}`;
    const { data: signed, error } = await admin.storage
      .from("payment-proofs")
      .createSignedUploadUrl(storagePath);

    if (error || !signed) {
      return apiError(
        "SIGNED_URL_FAILED",
        "Could not generate payment proof upload URL",
        500,
      );
    }

    return apiSuccess({
      storagePath,
      uploadUrl: signed.signedUrl,
      token: signed.token,
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected upload URL error", 500);
  }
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
    const storagePath = request.nextUrl.searchParams.get("path");

    if (!storagePath || !storagePath.startsWith(`${ctx.organizationId}/`)) {
      return apiError(
        "FORBIDDEN",
        "Access denied to this payment proof path",
        403,
      );
    }

    const admin = createSupabaseAdminClient();
    const isAdminOrOwner = ctx.role === "owner" || ctx.role === "admin";

    if (!isAdminOrOwner) {
      const { data: ownPayment } = await admin
        .from("fee_payments")
        .select("id, submitted_by")
        .eq("organization_id", ctx.organizationId)
        .eq("proof_storage_path", storagePath)
        .eq("submitted_by", ctx.userId)
        .maybeSingle();

      if (!ownPayment) {
        return apiError(
          "FORBIDDEN",
          "You are not authorized to view this payment proof",
          403,
        );
      }
    }

    const { data: signed, error } = await admin.storage
      .from("payment-proofs")
      .createSignedUrl(storagePath, 120);

    if (error || !signed) {
      return apiError("SIGNED_URL_FAILED", "Could not create view URL", 500);
    }

    return apiSuccess({ signedUrl: signed.signedUrl, expiresInSeconds: 120 });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected proof read error", 500);
  }
}
