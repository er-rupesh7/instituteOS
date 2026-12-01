import { z } from "zod";
import type { InstituteBrandingConfig } from "@/lib/branding/schema";

export const WEBSITE_SECTION_TYPES = [
  "hero",
  "text_image",
  "faculty_grid",
  "course_cards",
  "topper_grid",
  "testimonials",
  "announcement_banner",
  "admission_cta",
  "contact_section",
  "gallery",
] as const;

export type WebsiteSectionType = (typeof WEBSITE_SECTION_TYPES)[number];

export const galleryItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  imageUrl: z.string().trim().min(1).max(600),
  caption: z.string().trim().max(160).default(""),
});

export const websiteSectionSchema = z.object({
  id: z.string().trim().min(1).max(64),
  type: z.enum(WEBSITE_SECTION_TYPES),
  title: z.string().trim().min(1).max(160),
  subtitle: z.string().trim().max(600).default(""),
  body: z.string().trim().max(2500).default(""),
  imageUrl: z.string().trim().max(600).default(""),
  ctaLabel: z.string().trim().max(60).default(""),
  ctaHref: z.string().trim().max(300).default(""),
  secondaryCtaLabel: z.string().trim().max(60).default(""),
  secondaryCtaHref: z.string().trim().max(300).default(""),
  badgeText: z.string().trim().max(80).default(""),
  highlights: z.array(z.string().trim().max(160)).max(8).default([]),
  galleryItems: z.array(galleryItemSchema).max(12).default([]),
  visible: z.boolean().default(true),
  order: z.number().int().min(0),
});

export type WebsiteSection = z.infer<typeof websiteSectionSchema>;

export const websitePageSectionsSchema = z.array(websiteSectionSchema).max(30);

export function normalizeSectionOrders(
  sections: readonly WebsiteSection[],
): WebsiteSection[] {
  return [...sections]
    .sort((a, b) => a.order - b.order)
    .map((sec, idx) => ({ ...sec, order: idx }));
}

export function addWebsiteSection(
  sections: readonly WebsiteSection[],
  type: WebsiteSectionType,
  overrides: Partial<Omit<WebsiteSection, "id" | "type" | "order">> = {},
): WebsiteSection[] {
  const ordered = normalizeSectionOrders(sections);
  const nextOrder = ordered.length;
  const newSection: WebsiteSection = websiteSectionSchema.parse({
    id: `${type}-${Date.now().toString(36)}-${nextOrder}`,
    type,
    title: overrides.title ?? defaultTitleForSectionType(type),
    subtitle: overrides.subtitle ?? "",
    body: overrides.body ?? "",
    imageUrl: overrides.imageUrl ?? "",
    ctaLabel: overrides.ctaLabel ?? "",
    ctaHref: overrides.ctaHref ?? "",
    secondaryCtaLabel: overrides.secondaryCtaLabel ?? "",
    secondaryCtaHref: overrides.secondaryCtaHref ?? "",
    badgeText: overrides.badgeText ?? "",
    highlights: overrides.highlights ?? [],
    galleryItems: overrides.galleryItems ?? [],
    visible: overrides.visible ?? true,
    order: nextOrder,
  });
  return [...ordered, newSection];
}

export function reorderWebsiteSections(
  sections: readonly WebsiteSection[],
  fromIndex: number,
  toIndex: number,
): WebsiteSection[] {
  const ordered = normalizeSectionOrders(sections);
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= ordered.length ||
    toIndex >= ordered.length ||
    fromIndex === toIndex
  ) {
    return ordered;
  }

  const copy = [...ordered];
  const [moved] = copy.splice(fromIndex, 1);
  if (!moved) return ordered;
  copy.splice(toIndex, 0, moved);
  return copy.map((sec, idx) => ({ ...sec, order: idx }));
}

export function toggleWebsiteSectionVisibility(
  sections: readonly WebsiteSection[],
  sectionId: string,
  visible: boolean,
): WebsiteSection[] {
  return normalizeSectionOrders(sections).map((sec) =>
    sec.id === sectionId ? { ...sec, visible } : sec,
  );
}

export function updateWebsiteSection(
  sections: readonly WebsiteSection[],
  sectionId: string,
  patch: Partial<Omit<WebsiteSection, "id" | "type">>,
): WebsiteSection[] {
  return normalizeSectionOrders(sections).map((sec) =>
    sec.id === sectionId ? websiteSectionSchema.parse({ ...sec, ...patch }) : sec,
  );
}

export function removeWebsiteSection(
  sections: readonly WebsiteSection[],
  sectionId: string,
): WebsiteSection[] {
  return normalizeSectionOrders(sections.filter((s) => s.id !== sectionId));
}

export function getPublishedVisibleSections(
  sections: readonly WebsiteSection[],
): WebsiteSection[] {
  return normalizeSectionOrders(sections).filter((s) => s.visible);
}

function defaultTitleForSectionType(type: WebsiteSectionType): string {
  switch (type) {
    case "hero":
      return "Admissions Open for 2027 Batches";
    case "announcement_banner":
      return "Latest Announcements & Upcoming Tests";
    case "text_image":
      return "Why Choose Our Institute";
    case "course_cards":
      return "Courses & Batches";
    case "faculty_grid":
      return "Meet Our Experienced Faculty";
    case "topper_grid":
      return "Our Toppers & Results";
    case "testimonials":
      return "What Students & Parents Say";
    case "admission_cta":
      return "Scholarship & Admission Enquiry";
    case "gallery":
      return "Campus & Classroom Gallery";
    case "contact_section":
      return "Visit & Contact Us";
  }
}

export function createDefaultInstituteSections(
  branding: InstituteBrandingConfig,
): WebsiteSection[] {
  return [
    {
      id: "hero-main",
      type: "hero",
      badgeText: branding.headerTagline || "Admissions Open 2027",
      title: `Build Your Foundation & Top Ranks at ${branding.instituteName}`,
      subtitle: branding.website.description,
      body: "Small focused batches, experienced subject mentors, daily practice sheets (DPPs), proctored scholarship tests, and weekly parent progress reports.",
      imageUrl: "",
      ctaLabel: "Apply for Admission / Scholarship",
      ctaHref: "#enquiry",
      secondaryCtaLabel: "Student Portal Login",
      secondaryCtaHref: "/login/otp",
      highlights: [
        "Personal Academic Mentoring",
        "Topic-Wise Remedial Support",
        "Transparent Parent Reports",
      ],
      galleryItems: [],
      visible: true,
      order: 0,
    },
    {
      id: "announcements-main",
      type: "announcement_banner",
      badgeText: "Notice Board",
      title: "Upcoming Tests, Admission Dates & Scholarships",
      subtitle:
        "Official announcements published by our academic office.",
      body: "",
      imageUrl: "",
      ctaLabel: "Register for Admission Test",
      ctaHref: "#enquiry",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      highlights: [],
      galleryItems: [],
      visible: true,
      order: 1,
    },
    {
      id: "why-us-main",
      type: "text_image",
      badgeText: "Academic Pedagogy",
      title: `Why Students & Parents Trust ${branding.shortName}`,
      subtitle:
        "Structured testing, diagnostic leveling, and remedial follow-through for every student.",
      body: "Every student begins with a diagnostic evaluation that identifies strong and weak chapters early. Teachers assign targeted DPPs and mentor-guided remedial sessions so no student is left behind.",
      imageUrl: "",
      ctaLabel: "Explore Courses",
      ctaHref: "#courses",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      highlights: [
        "Concept-First Classroom & Digital Learning",
        "Server-Timed & Fairly Reviewed Assessments",
        "Dedicated Parent Consent & Attendance Transparency",
      ],
      galleryItems: [],
      visible: true,
      order: 2,
    },
    {
      id: "courses-main",
      type: "course_cards",
      badgeText: "Academic Programs",
      title: "Courses & Batches",
      subtitle:
        "Structured batches tailored for NEET, JEE, Boards, and Foundation learners.",
      body: "",
      imageUrl: "",
      ctaLabel: "Enquire for Batch",
      ctaHref: "#enquiry",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      highlights: [],
      galleryItems: [],
      visible: true,
      order: 3,
    },
    {
      id: "faculty-main",
      type: "faculty_grid",
      badgeText: "Mentors",
      title: "Our Subject Faculty",
      subtitle:
        "Dedicated full-time educators committed to conceptual mastery and individual attention.",
      body: "",
      imageUrl: "",
      ctaLabel: "",
      ctaHref: "",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      highlights: [],
      galleryItems: [],
      visible: true,
      order: 4,
    },
    {
      id: "toppers-main",
      type: "topper_grid",
      badgeText: "Hall of Fame",
      title: "Student Achievements & Toppers",
      subtitle:
        "Verified results published with explicit student and parent permission.",
      body: "",
      imageUrl: "",
      ctaLabel: "",
      ctaHref: "",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      highlights: [],
      galleryItems: [],
      visible: true,
      order: 5,
    },
    {
      id: "testimonials-main",
      type: "testimonials",
      badgeText: "Community",
      title: "Student & Parent Voices",
      subtitle: "Real stories from families in our institute batches.",
      body: "",
      imageUrl: "",
      ctaLabel: "",
      ctaHref: "",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      highlights: [],
      galleryItems: [],
      visible: true,
      order: 6,
    },
    {
      id: "admission-cta-main",
      type: "admission_cta",
      badgeText: "Admissions 2027",
      title: "Apply for Admission or Scholarship Test",
      subtitle:
        "Submit your student and guardian details below. Our academic counsellor will follow up with test dates and batch availability.",
      body: "",
      imageUrl: "",
      ctaLabel: "Submit Enquiry",
      ctaHref: "#enquiry",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      highlights: [],
      galleryItems: [],
      visible: true,
      order: 7,
    },
    {
      id: "contact-main",
      type: "contact_section",
      badgeText: "Campus Desk",
      title: "Contact & Campus Location",
      subtitle: "Reach our admission desk for counselling or campus visits.",
      body: "",
      imageUrl: "",
      ctaLabel: "",
      ctaHref: "",
      secondaryCtaLabel: "",
      secondaryCtaHref: "",
      highlights: [],
      galleryItems: [],
      visible: true,
      order: 8,
    },
  ];
}
