import { apiError, apiSuccess } from "@/lib/utils/api";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { getDefaultPortalForRole } from "@/lib/auth/rbac";
import type { OrgRole, PlatformRole } from "@/types/domain";

export async function GET() {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();

  if (authErr || !user) {
    return apiError("UNAUTHORIZED", "Not authenticated", 401);
  }

  const admin = createSupabaseAdminClient();

  const { data: superAdmin } = await admin
    .from("platform_admins")
    .select("user_id, is_active")
    .eq("user_id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (superAdmin) {
    return apiSuccess({
      userId: user.id,
      role: "super_admin" as PlatformRole,
      redirectPath: getDefaultPortalForRole("super_admin"),
      organizationId: null,
    });
  }

  const { data: memberships } = await admin
    .from("organization_memberships")
    .select("organization_id, role, organizations(slug, name)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(5);

  const primary = memberships?.[0];
  if (!primary) {
    return apiError(
      "NO_ACTIVE_MEMBERSHIP",
      "No active institute role assigned to this account",
      403,
    );
  }

  const role = primary.role as OrgRole;
  return apiSuccess({
    userId: user.id,
    role,
    redirectPath: getDefaultPortalForRole(role),
    organizationId: primary.organization_id,
    memberships: memberships ?? [],
  });
}
