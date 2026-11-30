import type { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { OrgRole } from "@/types/domain";
import { hasPermission, type Permission } from "./rbac";

export interface AuthenticatedTenantContext {
  userId: string;
  email: string | null;
  organizationId: string;
  organizationSlug: string;
  role: OrgRole;
  isSuperAdmin: boolean;
}

export class AuthContextError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Resolves the authenticated user and validates their active organization
 * membership strictly on the server. Never trusts a client-supplied org_id
 * without verifying membership in `organization_memberships`.
 */
export async function resolveTenantContext(
  request?: NextRequest,
  requiredPermission?: Permission,
): Promise<AuthenticatedTenantContext> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new AuthContextError("UNAUTHORIZED", "Authentication required", 401);
  }

  const admin = createSupabaseAdminClient();

  const requestedOrgId =
    request?.headers.get("x-organization-id") ??
    request?.cookies.get("coachhub_org_id")?.value ??
    null;

  const { data: memberships, error: memError } = await admin
    .from("organization_memberships")
    .select(
      "organization_id, role, status, organizations!inner(id, slug, status)",
    )
    .eq("user_id", user.id)
    .eq("status", "active");

  if (memError) {
    throw new AuthContextError(
      "MEMBERSHIP_LOOKUP_FAILED",
      "Unable to verify organization membership",
      500,
    );
  }

  type MembershipRow = {
    organization_id: string;
    role: OrgRole;
    status: string;
    organizations: { id: string; slug: string; status: string };
  };

  const rows = (memberships ?? []) as unknown as MembershipRow[];

  let matched: MembershipRow | undefined;
  if (requestedOrgId) {
    matched = rows.find((r) => r.organization_id === requestedOrgId);
    if (!matched) {
      throw new AuthContextError(
        "TENANT_MISMATCH",
        "User does not belong to the requested organization",
        403,
      );
    }
  } else {
    matched = rows[0];
  }

  if (!matched) {
    throw new AuthContextError(
      "NO_ACTIVE_ORGANIZATION",
      "No active organization membership found for user",
      403,
    );
  }

  if (matched.organizations.status !== "active") {
    throw new AuthContextError(
      "ORGANIZATION_SUSPENDED",
      "Organization is currently suspended",
      403,
    );
  }

  if (requiredPermission && !hasPermission(matched.role, requiredPermission)) {
    throw new AuthContextError(
      "FORBIDDEN",
      "Insufficient permissions for this action",
      403,
    );
  }

  return {
    userId: user.id,
    email: user.email ?? null,
    organizationId: matched.organization_id,
    organizationSlug: matched.organizations.slug,
    role: matched.role,
    isSuperAdmin: false,
  };
}
