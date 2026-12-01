import type { NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { resolveAuthenticatedUser } from "./session";
import { AuthContextError } from "./tenant";

export interface SuperAdminContext {
  userId: string;
  email: string;
}

/**
 * Strictly verifies that the caller is an active platform Super Admin in
 * `platform_admins`. Institute owners/admins in `organization_memberships`
 * are NEVER granted access here. Supports both SSR cookies and Bearer JWTs.
 */
export async function resolveSuperAdminContext(
  request?: NextRequest | Request,
): Promise<SuperAdminContext> {
  const { user, error: userError } = await resolveAuthenticatedUser(request);

  if (userError || !user) {
    throw new AuthContextError("UNAUTHORIZED", "Authentication required", 401);
  }

  const admin = createSupabaseAdminClient();
  const { data: platformAdmin, error } = await admin
    .from("platform_admins")
    .select("user_id, email, is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (error || !platformAdmin) {
    throw new AuthContextError(
      "SUPER_ADMIN_REQUIRED",
      "Platform Super Admin privileges are required for this endpoint",
      403,
    );
  }

  return {
    userId: platformAdmin.user_id,
    email: platformAdmin.email,
  };
}
