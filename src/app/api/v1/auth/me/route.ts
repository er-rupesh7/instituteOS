import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/utils/api";
import { resolveAuthenticatedUser } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { getDefaultPortalForRole } from "@/lib/auth/rbac";
import type { OrgRole, PlatformRole } from "@/types/domain";

export async function GET(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  const { user, error: authErr } = await resolveAuthenticatedUser(request);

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

  const requestedOrgId =
    request.headers.get("x-organization-id") ??
    request.cookies.get("coachhub_org_id")?.value ??
    null;
  const requestedOrgSlug = request.nextUrl.searchParams.get("orgSlug");

  const { data: memberships } = await admin
    .from("organization_memberships")
    .select("organization_id, role, organizations(id, slug, name, status)")
    .eq("user_id", user.id)
    .eq("status", "active")
    .limit(10);

  type MembershipEntry = {
    organization_id: string;
    role: string;
    organizations: { id: string; slug: string; name: string; status: string } | null;
  };

  const rows = (memberships ?? []) as unknown as MembershipEntry[];
  let primary: MembershipEntry | undefined = rows[0];

  if (requestedOrgId) {
    primary = rows.find((m) => m.organization_id === requestedOrgId);
    if (!primary) {
      return apiError(
        "TENANT_MISMATCH",
        "Account does not belong to the requested organization",
        403,
      );
    }
  } else if (requestedOrgSlug) {
    primary = rows.find((m) => m.organizations?.slug === requestedOrgSlug);
    if (!primary) {
      return apiError(
        "TENANT_MISMATCH",
        "Account does not belong to the specified institute",
        403,
      );
    }
  }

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
    organizationSlug: primary.organizations?.slug ?? null,
    memberships: rows,
  });
}
