import { z } from "zod";
import { LOCALES, ORG_ROLES, STUDENT_LEVELS } from "@/types/domain";

export const uuidSchema = z.string().uuid("Invalid identifier");

export const indianPhoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[1-9]\d{9,14}$/, "Enter a valid phone number with country code");

export const staffLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const staffRegisterOrgSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8).max(72),
  organizationName: z.string().trim().min(2).max(140),
  organizationSlug: z
    .string()
    .trim()
    .min(3)
    .max(50)
    .regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers, and hyphens only"),
  defaultLocale: z.enum(LOCALES).default("en"),
});

export const otpRequestSchema = z.object({
  phone: indianPhoneSchema,
  organizationSlug: z.string().trim().min(2).max(50).optional(),
});

export const otpVerifySchema = z.object({
  phone: indianPhoneSchema,
  token: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit OTP"),
});

export const leadCreateSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: indianPhoneSchema,
  email: z.string().trim().email().optional().or(z.literal("")),
  targetExam: z.string().trim().min(2).max(80),
  currentClass: z.string().trim().min(1).max(40),
  source: z.string().trim().min(2).max(40).default("website"),
  notes: z.string().trim().max(1000).optional(),
});

export const leadStageUpdateSchema = z.object({
  stage: z.enum([
    "new",
    "contacted",
    "test_scheduled",
    "test_taken",
    "offered",
    "enrolled",
    "lost",
  ]),
  notes: z.string().trim().max(1000).optional(),
});

export const consentGrantSchema = z.object({
  studentId: uuidSchema,
  guardianId: uuidSchema,
  consentType: z.enum(["camera_proctoring", "data_processing", "terms"]),
  policyVersion: z.string().trim().min(1).max(40),
  verificationMethod: z.enum(["otp", "checkbox_signed"]),
  accepted: z.literal(true, {
    message: "Explicit guardian acceptance is required",
  }),
});

export const questionOptionSchema = z.object({
  id: z.string().trim().min(1).max(16),
  textMd: z.string().trim().min(1).max(4000),
});

export const createQuestionSchema = z.object({
  subjectId: uuidSchema,
  topicId: uuidSchema.optional(),
  questionType: z.enum([
    "single_choice",
    "multiple_choice",
    "numerical",
    "integer",
  ]),
  difficulty: z.enum(["easy", "medium", "hard"]).default("medium"),
  stemMd: z.string().trim().min(3).max(10000),
  options: z.array(questionOptionSchema).max(8).default([]),
  correctAnswer: z.union([
    z.object({ optionId: z.string().min(1) }),
    z.object({ optionIds: z.array(z.string().min(1)).min(1) }),
    z.object({ value: z.number(), tolerance: z.number().min(0).default(0.01) }),
  ]),
  explanationMd: z.string().max(10000).default(""),
  marksPositive: z.number().min(0.5).max(100).default(4),
  marksNegative: z.number().min(0).max(100).default(1),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
});

export const createTestSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(2000).default(""),
  testType: z.enum(["admission", "scholarship", "practice", "mock", "remedial"]),
  durationMinutes: z.number().int().min(5).max(360),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime().optional(),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
  proctoringEnabled: z.boolean().default(false),
  snapshotIntervalSec: z.number().int().min(15).max(300).default(45),
  maxTabSwitches: z.number().int().min(0).max(50).default(3),
  questionIds: z.array(uuidSchema).min(1).max(300),
});

export const startAttemptSchema = z.object({
  testId: uuidSchema,
  deviceCheckPassed: z.boolean().default(false),
});

export const autosaveAnswersSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: uuidSchema,
        selectedAnswer: z.unknown().nullable(),
        isMarkedForReview: z.boolean().default(false),
        timeSpentSec: z.number().int().min(0).max(86400).default(0),
        clientSequence: z.number().int().min(0),
      }),
    )
    .min(1)
    .max(200),
});

export const proctoringEventSchema = z.object({
  attemptId: uuidSchema,
  eventType: z.enum([
    "tab_switch",
    "window_blur",
    "fullscreen_exit",
    "camera_denied",
    "offline_gap",
    "device_check_passed",
  ]),
  severity: z.number().int().min(1).max(10).default(2),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export const proctoringReviewSchema = z.object({
  decision: z.enum(["cleared", "flagged"]),
  reviewNotes: z.string().trim().min(5).max(1000),
});

export const scholarshipDecisionSchema = z.object({
  status: z.enum(["approved", "adjusted", "rejected"]),
  approvedPercent: z.number().min(0).max(100),
  reason: z.string().trim().min(5).max(500),
});

export const levelOverrideSchema = z.object({
  studentId: uuidSchema,
  assignedLevel: z.enum(STUDENT_LEVELS),
  reason: z.string().trim().min(5).max(500),
});

export const membershipAssignSchema = z.object({
  userId: uuidSchema,
  role: z.enum(ORG_ROLES),
  branchId: uuidSchema.optional(),
});
