import type { OrgRole, PlatformRole } from "@/types/domain";

export type Permission =
  | "org:manage"
  | "staff:manage"
  | "website:manage"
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
  | "payments:submit"
  | "payments:verify"
  | "payments:settings"
  | "remedial:manage"
  | "platform:manage";

const ADMIN_PERMISSIONS: readonly Permission[] = [
  "org:manage",
  "staff:manage",
  "website:manage",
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
  "payments:submit",
  "payments:verify",
  "payments:settings",
  "remedial:manage",
];

const ROLE_PERMISSIONS: Record<PlatformRole, readonly Permission[]> = {
  super_admin: ["platform:manage"],
  owner: ADMIN_PERMISSIONS,
  director: ADMIN_PERMISSIONS,
  admin: ADMIN_PERMISSIONS,
  management: [
    "website:manage",
    "crm:read",
    "crm:write",
    "consent:read",
    "consent:write",
    "tests:read",
    "batches:manage",
    "fees:manage",
    "payments:submit",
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
    "payments:submit",
  ],
  student: [
    "tests:read",
    "attempt:take",
    "consent:read",
    "fees:pay",
    "payments:submit",
  ],
  parent: ["consent:read", "consent:write", "fees:pay", "payments:submit"],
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
    role === "director" ||
    role === "admin" ||
    role === "management" ||
    role === "teacher" ||
    role === "counsellor"
  );
}

export function getDefaultPortalForRole(role: PlatformRole): string {
  switch (role) {
    case "super_admin":
      return "/super-admin";
    case "owner":
    case "director":
    case "admin":
      return "/admin";
    case "management":
    case "counsellor":
      return "/management";
    case "teacher":
      return "/teacher";
    case "parent":
      return "/parent";
    case "student":
    default:
      return "/student";
  }
}
