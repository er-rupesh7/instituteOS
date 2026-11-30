import type { OrgRole, PlatformRole } from "@/types/domain";

export type Permission =
  | "org:manage"
  | "staff:manage"
  | "crm:read"
  | "crm:write"
  | "consent:read"
  | "consent:write"
  | "questions:read"
  | "questions:write"
  | "tests:read"
  | "tests:write"
  | "attempt:take"
  | "proctoring:review"
  | "scholarship:approve"
  | "batches:manage"
  | "attendance:mark"
  | "dpp:manage"
  | "fees:manage"
  | "fees:pay"
  | "remedial:manage"
  | "platform:manage";

const ROLE_PERMISSIONS: Record<PlatformRole, readonly Permission[]> = {
  super_admin: [
    "platform:manage",
    "org:manage",
    "staff:manage",
    "crm:read",
    "consent:read",
    "tests:read",
    "proctoring:review",
    "scholarship:approve",
  ],
  owner: [
    "org:manage",
    "staff:manage",
    "crm:read",
    "crm:write",
    "consent:read",
    "consent:write",
    "questions:read",
    "questions:write",
    "tests:read",
    "tests:write",
    "proctoring:review",
    "scholarship:approve",
    "batches:manage",
    "attendance:mark",
    "dpp:manage",
    "fees:manage",
    "remedial:manage",
  ],
  admin: [
    "org:manage",
    "staff:manage",
    "crm:read",
    "crm:write",
    "consent:read",
    "consent:write",
    "questions:read",
    "questions:write",
    "tests:read",
    "tests:write",
    "proctoring:review",
    "scholarship:approve",
    "batches:manage",
    "attendance:mark",
    "dpp:manage",
    "fees:manage",
    "remedial:manage",
  ],
  teacher: [
    "questions:read",
    "questions:write",
    "tests:read",
    "tests:write",
    "attendance:mark",
    "dpp:manage",
    "remedial:manage",
  ],
  counsellor: [
    "crm:read",
    "crm:write",
    "consent:read",
    "consent:write",
    "tests:read",
  ],
  student: ["tests:read", "attempt:take", "consent:read"],
  parent: ["consent:read", "consent:write", "fees:pay"],
};

export function hasPermission(
  role: PlatformRole,
  permission: Permission,
): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function isStaffRole(role: OrgRole): boolean {
  return (
    role === "owner" ||
    role === "admin" ||
    role === "teacher" ||
    role === "counsellor"
  );
}
