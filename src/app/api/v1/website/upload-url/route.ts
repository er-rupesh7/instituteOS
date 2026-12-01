import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";

const mediaUploadSchema = z.object({
  category: z.enum(["logo", "hero", "faculty", "topper", "gallery"]),
  fileExt: z.enum(["png", "jpg", "jpeg", "webp", "svg"]).default("webp"),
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
    const ctx = await resolveTenantContext(request, "website:manage");
    const body = await request.json().catch(() => null);
    const parsed = mediaUploadSchema.safeParse(body);
    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid image upload request", 400);
    }

    const admin = createSupabaseAdminClient();
    const path = `${ctx.organizationId}/website/${parsed.data.category}_${Date.now()}.${parsed.data.fileExt}`;

    const { data: signed, error } = await admin.storage
      .from("branding-assets")
      .createSignedUploadUrl(path);

    if (error || !signed) {
      return apiError("SIGNED_URL_FAILED", "Could not mint image upload URL", 500);
    }

    const { data: publicUrlData } = admin.storage
      .from("branding-assets")
      .getPublicUrl(path);

    return apiSuccess({
      storagePath: path,
      uploadUrl: signed.signedUrl,
      publicUrl: publicUrlData.publicUrl,
    });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected upload error", 500);
  }
}
