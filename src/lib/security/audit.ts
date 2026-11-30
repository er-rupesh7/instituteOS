import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export interface AuditLogInput {
  organizationId: string | null;
  actorUserId: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
  ipAddress?: string;
}

export async function recordAuditLog(input: AuditLogInput): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    await admin.from("audit_logs").insert({
      organization_id: input.organizationId,
      actor_user_id: input.actorUserId,
      actor_role: input.actorRole,
      action: input.action,
      entity_type: input.entityType,
      entity_id: input.entityId,
      before_json: input.before ?? null,
      after_json: input.after ?? null,
      ip_address: input.ipAddress ?? null,
    });
  } catch (error) {
    // Audit logging failures are surfaced to server logs without crashing read paths
    console.error("[audit] Failed to persist audit log", error);
  }
}
