import type { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { AuthContextError } from "@/lib/auth/tenant";
import { resolveSuperAdminContext } from "@/lib/auth/super-admin";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { recordAuditLog } from "@/lib/security/audit";

const updatePlatformSettingSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(/^[a-z0-9_.-]+$/),
  valueJson: z.record(z.string(), z.unknown()),
  description: z.string().trim().max(300).optional(),
});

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
    const sa = await resolveSuperAdminContext(request);
    const body = await request.json().catch(() => null);
    const parsed = updatePlatformSettingSchema.safeParse(body);
    if (!parsed.success) {
      return apiError("VALIDATION_ERROR", "Invalid setting payload", 400);
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("platform_settings")
      .upsert(
        {
          key: parsed.data.key,
          value_json: parsed.data.valueJson,
          ...(parsed.data.description
            ? { description: parsed.data.description }
            : {}),
          updated_by: sa.userId,
        },
        { onConflict: "key" },
      )
      .select("*")
      .single();

    if (error || !data) {
      return apiError("SETTING_SAVE_FAILED", "Could not save platform setting", 500);
    }

    await recordAuditLog({
      organizationId: null,
      actorUserId: sa.userId,
      actorRole: "super_admin",
      action: "super_admin.setting_updated",
      entityType: "platform_setting",
      entityId: parsed.data.key,
      after: parsed.data.valueJson,
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ setting: data });
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected error updating settings", 500);
  }
}
