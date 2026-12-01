import { describe, expect, it } from "vitest";
import {
  cmsTestimonialSchema,
  cmsTopperSchema,
  consentGrantSchema,
  createQuestionSchema,
  leadCreateSchema,
  proctoringReviewSchema,
  scholarshipDecisionSchema,
  staffRegisterOrgSchema,
} from "./index";

describe("Shared Zod Validators", () => {
  it("validates organization slug rules and rejects invalid slugs", () => {
    expect(
      staffRegisterOrgSchema.safeParse({
        fullName: "Dr. Sharma",
        email: "owner@academy.in",
        password: "StrongPassword123",
        organizationName: "Apex Academy",
        organizationSlug: "apex-academy",
        defaultLocale: "hi",
      }).success,
    ).toBe(true);

    expect(
      staffRegisterOrgSchema.safeParse({
        fullName: "Dr. Sharma",
        email: "owner@academy.in",
        password: "StrongPassword123",
        organizationName: "Apex Academy",
        organizationSlug: "Apex_Academy!",
      }).success,
    ).toBe(false);
  });

  it("requires explicit accepted=true for guardian consent", () => {
    const base = {
      studentId: "11111111-1111-4111-8111-111111111111",
      guardianId: "22222222-2222-4222-8222-222222222222",
      consentType: "camera_proctoring",
      policyVersion: "2026.1",
      verificationMethod: "otp",
    };

    expect(consentGrantSchema.safeParse({ ...base, accepted: false }).success).toBe(
      false,
    );
    expect(consentGrantSchema.safeParse({ ...base, accepted: true }).success).toBe(
      true,
    );
  });

  it("validates lead phone format, question payloads, proctoring review notes, and scholarship bounds", () => {
    expect(
      leadCreateSchema.safeParse({
        fullName: "Riya Patil",
        phone: "+919820012345",
        guardianName: "Suresh Patil",
        interestedCourse: "Sankalp NEET",
        targetExam: "NEET UG",
        currentClass: "11",
      }).success,
    ).toBe(true);

    // Toppers & testimonials cannot be published without explicit consent
    expect(
      cmsTopperSchema.safeParse({
        studentName: "Aarav",
        examName: "NEET",
        rankOrScore: "690/720",
        publicationConsentGranted: false,
        isPublished: true,
      }).success,
    ).toBe(false);

    expect(
      cmsTestimonialSchema.safeParse({
        authorName: "Parent",
        authorRole: "parent",
        quote: "Great weekly reporting and mentoring.",
        publicationConsentGranted: true,
        isPublished: true,
      }).success,
    ).toBe(true);

    expect(
      createQuestionSchema.safeParse({
        subjectId: "11111111-1111-4111-8111-111111111111",
        questionType: "single_choice",
        stemMd: "What is SI unit of force?",
        options: [
          { id: "A", textMd: "Newton" },
          { id: "B", textMd: "Joule" },
        ],
        correctAnswer: { optionId: "A" },
      }).success,
    ).toBe(true);

    expect(
      proctoringReviewSchema.safeParse({
        decision: "cleared",
        reviewNotes: "ok",
      }).success,
    ).toBe(false);

    expect(
      scholarshipDecisionSchema.safeParse({
        status: "adjusted",
        approvedPercent: 50,
        reason: "Verified merit adjustment by academic board",
      }).success,
    ).toBe(true);
  });
});
