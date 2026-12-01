export const ORG_ROLES = [
  "owner",
  "director",
  "admin",
  "management",
  "teacher",
  "counsellor",
  "student",
  "parent",
] as const;

export type OrgRole = (typeof ORG_ROLES)[number];

export type PlatformRole = "super_admin" | OrgRole;

export const STAFF_ROLES: readonly OrgRole[] = [
  "owner",
  "director",
  "admin",
  "management",
  "teacher",
  "counsellor",
];

export const STUDENT_LEVELS = ["A+", "A", "B", "C", "D"] as const;
export type StudentLevel = (typeof STUDENT_LEVELS)[number];

export const LOCALES = ["en", "hi", "mr"] as const;
export type AppLocale = (typeof LOCALES)[number];

export type QuestionType =
  | "single_choice"
  | "multiple_choice"
  | "numerical"
  | "integer";

export type AttemptStatus =
  | "not_started"
  | "in_progress"
  | "submitted"
  | "evaluated"
  | "invalidated";

export type ProctoringStatus =
  | "not_required"
  | "pending_review"
  | "cleared"
  | "flagged";

export type ConsentType = "camera_proctoring" | "data_processing" | "terms";

export interface ApiMeta {
  requestId: string;
  timestamp: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error: ApiErrorPayload | null;
  meta: ApiMeta;
}
