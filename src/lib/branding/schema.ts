import { z } from "zod";
import { LOCALES } from "@/types/domain";

const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, "Must be a 6-digit hex color such as #1d4ed8");

export const instituteBrandingSchema = z.object({
  instituteName: z.string().trim().min(2).max(140),
  shortName: z.string().trim().min(1).max(32),
  logoPath: z.string().trim().min(1).max(500).default("/icon.svg"),
  faviconPath: z.string().trim().min(1).max(500).default("/icon.svg"),
  primaryColor: hexColorSchema.default("#1d4ed8"),
  secondaryColor: hexColorSchema.default("#0f172a"),
  theme: z.enum(["light", "dark", "system"]).default("light"),
  login: z
    .object({
      title: z.string().trim().min(2).max(120).default("Welcome Back"),
      subtitle: z
        .string()
        .trim()
        .max(240)
        .default("Sign in to access your institute portal"),
    })
    .default({
      title: "Welcome Back",
      subtitle: "Sign in to access your institute portal",
    }),
  headerTagline: z.string().trim().max(160).default(""),
  website: z
    .object({
      title: z.string().trim().max(160).default("CoachHub"),
      description: z.string().trim().max(500).default(""),
    })
    .default({ title: "CoachHub", description: "" }),
  footerText: z
    .string()
    .trim()
    .max(300)
    .default("Dedicated to Academic Excellence."),
  contact: z
    .object({
      email: z.string().trim().email().or(z.literal("")).default(""),
      phone: z.string().trim().max(30).default(""),
      address: z.string().trim().max(300).default(""),
    })
    .default({ email: "", phone: "", address: "" }),
  socialLinks: z
    .object({
      website: z.string().trim().max(300).default(""),
      youtube: z.string().trim().max(300).default(""),
      instagram: z.string().trim().max(300).default(""),
    })
    .default({ website: "", youtube: "", instagram: "" }),
  defaultLocale: z.enum(LOCALES).default("en"),
  availableLocales: z.array(z.enum(LOCALES)).min(1).default(["en", "hi", "mr"]),
  receiptBranding: z
    .object({
      footerText: z
        .string()
        .trim()
        .max(300)
        .default("Computer-generated fee receipt."),
    })
    .default({ footerText: "Computer-generated fee receipt." }),
  reportBranding: z
    .object({
      headerText: z
        .string()
        .trim()
        .max(200)
        .default("Student Performance Report"),
    })
    .default({ headerText: "Student Performance Report" }),
  notificationBranding: z
    .object({
      senderName: z.string().trim().max(120).default("Academic Office"),
    })
    .default({ senderName: "Academic Office" }),
  customDomain: z.string().trim().max(255).default(""),
});

export type InstituteBrandingConfig = z.infer<typeof instituteBrandingSchema>;

export const updateOrgBrandingSchema = instituteBrandingSchema.partial();
export type UpdateOrgBrandingInput = z.infer<typeof updateOrgBrandingSchema>;
