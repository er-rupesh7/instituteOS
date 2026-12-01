import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { AuthContextError } from "./tenant";

export interface SuperAdminContext {
  userId: string;
  email: string;
}

/**
 * Strictly verifies that the caller is an active platform Super Admin in
 * `platform_admins`. Institute owners/admins in `organization_memberships`
 * are NEVER granted access here.
 */
export async function resolveSuperAdminContext(): Promise<SuperAdminContext> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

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
