import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  cmsAnnouncementSchema,
  cmsCourseSchema,
  cmsFacultySchema,
  cmsTestimonialSchema,
  cmsTopperSchema,
  uuidSchema,
} from "@/lib/validators";
import { apiError, apiSuccess, getClientIp } from "@/lib/utils/api";
import { resolveTenantContext, AuthContextError } from "@/lib/auth/tenant";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateEnvironment } from "@/lib/env";
import { recordAuditLog } from "@/lib/security/audit";

const itemActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("course"),
    operation: z.enum(["upsert", "delete"]).default("upsert"),
    data: cmsCourseSchema.optional(),
    id: uuidSchema.optional(),
  }),
  z.object({
    kind: z.literal("faculty"),
    operation: z.enum(["upsert", "delete"]).default("upsert"),
    data: cmsFacultySchema.optional(),
    id: uuidSchema.optional(),
  }),
  z.object({
    kind: z.literal("topper"),
    operation: z.enum(["upsert", "delete"]).default("upsert"),
    data: cmsTopperSchema.optional(),
    id: uuidSchema.optional(),
  }),
  z.object({
    kind: z.literal("testimonial"),
    operation: z.enum(["upsert", "delete"]).default("upsert"),
    data: cmsTestimonialSchema.optional(),
    id: uuidSchema.optional(),
  }),
  z.object({
    kind: z.literal("announcement"),
    operation: z.enum(["upsert", "delete"]).default("upsert"),
    data: cmsAnnouncementSchema.optional(),
    id: uuidSchema.optional(),
  }),
]);

const TABLE_BY_KIND = {
  course: "public_courses",
  faculty: "faculty_members",
  topper: "topper_achievements",
  testimonial: "testimonials",
  announcement: "announcements",
} as const;

export async function POST(request: NextRequest) {
  const env = validateEnvironment();
  if (!env.supabaseServerReady) {
    return apiError(
      "SUPABASE_NOT_CONFIGURED",
      "Supabase credentials are not configured yet.",
      503,
    );
  }

  try {
    const ctx = await resolveTenantContext(request, "website:manage");
    const body = await request.json().catch(() => null);
    const parsed = itemActionSchema.safeParse(body);

    if (!parsed.success) {
      return apiError(
        "VALIDATION_ERROR",
        "Invalid CMS item payload",
        400,
        parsed.error.flatten(),
      );
    }

    const payload = parsed.data;
    const table = TABLE_BY_KIND[payload.kind];
    const admin = createSupabaseAdminClient();

    if (payload.operation === "delete") {
      if (!payload.id) {
        return apiError("VALIDATION_ERROR", "Missing item id to delete", 400);
      }
      const { error } = await admin
        .from(table)
        .delete()
        .eq("id", payload.id)
        .eq("organization_id", ctx.organizationId);

      if (error) {
        return apiError("DELETE_FAILED", "Could not delete item", 500);
      }
      await recordAuditLog({
        organizationId: ctx.organizationId,
        actorUserId: ctx.userId,
        actorRole: ctx.role,
        action: `website.${payload.kind}_deleted`,
        entityType: table,
        entityId: payload.id,
        ipAddress: getClientIp(request),
      });
      return apiSuccess({ deleted: true, id: payload.id });
    }

    if (!payload.data) {
      return apiError("VALIDATION_ERROR", "Missing item data", 400);
    }

    let rowPayload: Record<string, unknown> = {
      organization_id: ctx.organizationId,
    };

    if (payload.kind === "course") {
      const d = payload.data;
      rowPayload = {
        ...rowPayload,
        ...(d.id ? { id: d.id } : {}),
        title: d.title,
        target_exam: d.targetExam,
        eligibility: d.eligibility,
        batch_schedule: d.batchSchedule,
        fee_summary: d.feeSummary,
        display_order: d.displayOrder,
        is_published: d.isPublished,
      };
    } else if (payload.kind === "faculty") {
      const d = payload.data;
      rowPayload = {
        ...rowPayload,
        ...(d.id ? { id: d.id } : {}),
        full_name: d.fullName,
        designation: d.designation,
        subject_specialty: d.subjectSpecialty,
        qualification: d.qualification,
        experience_years: d.experienceYears,
        photo_url: d.photoUrl || null,
        bio: d.bio,
        display_order: d.displayOrder,
        is_published: d.isPublished,
      };
    } else if (payload.kind === "topper") {
      const d = payload.data;
      rowPayload = {
        ...rowPayload,
        ...(d.id ? { id: d.id } : {}),
        student_id: d.studentId ?? null,
        student_name: d.studentName,
        exam_name: d.examName,
        rank_or_score: d.rankOrScore,
        achievement_year: d.achievementYear,
        photo_url: d.photoUrl || null,
        quote: d.quote,
        publication_consent_granted: d.publicationConsentGranted,
        display_order: d.displayOrder,
        is_published: d.isPublished,
      };
    } else if (payload.kind === "testimonial") {
      const d = payload.data;
      rowPayload = {
        ...rowPayload,
        ...(d.id ? { id: d.id } : {}),
        author_name: d.authorName,
        author_role: d.authorRole,
        cohort_label: d.cohortLabel,
        quote: d.quote,
        rating: d.rating,
        publication_consent_granted: d.publicationConsentGranted,
        is_published: d.isPublished,
      };
    } else if (payload.kind === "announcement") {
      const d = payload.data;
      rowPayload = {
        ...rowPayload,
        ...(d.id ? { id: d.id } : {}),
        title: d.title,
        summary: d.summary,
        category: d.category,
        cta_label: d.ctaLabel,
        cta_href: d.ctaHref,
        is_published: d.isPublished,
      };
    }

    const { data: saved, error } = await admin
      .from(table)
      .upsert(rowPayload)
      .select("*")
      .single();

    if (error || !saved) {
      return apiError("SAVE_FAILED", "Could not save CMS item", 500);
    }

    await recordAuditLog({
      organizationId: ctx.organizationId,
      actorUserId: ctx.userId,
      actorRole: ctx.role,
      action: `website.${payload.kind}_saved`,
      entityType: table,
      entityId: saved.id,
      after: rowPayload,
      ipAddress: getClientIp(request),
    });

    return apiSuccess({ item: saved }, 201);
  } catch (err) {
    if (err instanceof AuthContextError) {
      return apiError(err.code, err.message, err.status);
    }
    return apiError("INTERNAL_ERROR", "Unexpected CMS item error", 500);
  }
}
