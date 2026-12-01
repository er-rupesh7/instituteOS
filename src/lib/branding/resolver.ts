import fs from "fs";
import path from "path";
import {
  instituteBrandingSchema,
  type InstituteBrandingConfig,
  type UpdateOrgBrandingInput,
} from "./schema";

export const SYSTEM_DEFAULT_BRANDING: InstituteBrandingConfig = {
  instituteName: "CoachHub",
  shortName: "CoachHub",
  logoPath: "/icon.svg",
  faviconPath: "/icon.svg",
  primaryColor: "#1d4ed8",
  secondaryColor: "#0f172a",
  theme: "light",
  login: {
    title: "Institute Portal Sign In",
    subtitle: "Sign in to access your institute portal",
  },
  headerTagline: "Multi-Tenant Operating System for Coaching Institutes",
  website: {
    title: "Apex Science Academy — Coaching Institute Platform",
    description:
      "Structured coaching with scholarship tests, experienced faculty, DPPs, attendance, and transparent parent reports.",
  },
  footerText: "Dedicated to Academic Excellence.",
  contact: {
    email: "",
    phone: "",
    address: "",
  },
  socialLinks: {
    website: "",
    youtube: "",
    instagram: "",
  },
  defaultLocale: "en",
  availableLocales: ["en", "hi", "mr"],
  receiptBranding: {
    footerText: "Computer-generated fee receipt.",
  },
  reportBranding: {
    headerText: "Official Student Performance & Attendance Report",
  },
  notificationBranding: {
    senderName: "Academic Office",
  },
  customDomain: "",
};

/**
 * Loads and validates the deployment-level white-label JSON configuration.
 * Precedence: SYSTEM_DEFAULT_BRANDING < config/institute.config.json < org DB branding.
 */
export function loadDeploymentBrandingConfig(
  customConfigPath?: string,
): InstituteBrandingConfig {
  const configuredPath =
    customConfigPath ??
    process.env.INSTITUTE_CONFIG_PATH ??
    "config/institute.config.json";
  const resolvedPath = path.isAbsolute(configuredPath)
    ? configuredPath
    : path.join(process.cwd(), configuredPath);

  if (!fs.existsSync(resolvedPath)) {
    return SYSTEM_DEFAULT_BRANDING;
  }

  try {
    const raw = fs.readFileSync(resolvedPath, "utf8");
    const parsedJson = JSON.parse(raw) as unknown;
    const validated = instituteBrandingSchema.safeParse(parsedJson);
    if (!validated.success) {
      console.warn(
        "[branding] Invalid institute.config.json; falling back to defaults.",
        validated.error.flatten(),
      );
      return SYSTEM_DEFAULT_BRANDING;
    }
    return validated.data;
  } catch (error) {
    console.warn("[branding] Unable to read institute.config.json:", error);
    return SYSTEM_DEFAULT_BRANDING;
  }
}

/**
 * Merges deployment defaults with an organization's database branding overrides.
 * Organization overrides win over deployment defaults without leaking across orgs.
 */
export function mergeBrandingConfig(
  deploymentDefaults: InstituteBrandingConfig,
  orgOverride?: UpdateOrgBrandingInput | null,
): InstituteBrandingConfig {
  if (!orgOverride) {
    return deploymentDefaults;
  }

  return instituteBrandingSchema.parse({
    ...deploymentDefaults,
    ...orgOverride,
    login: {
      ...deploymentDefaults.login,
      ...(orgOverride.login ?? {}),
    },
    website: {
      ...deploymentDefaults.website,
      ...(orgOverride.website ?? {}),
    },
    contact: {
      ...deploymentDefaults.contact,
      ...(orgOverride.contact ?? {}),
    },
    socialLinks: {
      ...deploymentDefaults.socialLinks,
      ...(orgOverride.socialLinks ?? {}),
    },
    receiptBranding: {
      ...deploymentDefaults.receiptBranding,
      ...(orgOverride.receiptBranding ?? {}),
    },
    reportBranding: {
      ...deploymentDefaults.reportBranding,
      ...(orgOverride.reportBranding ?? {}),
    },
    notificationBranding: {
      ...deploymentDefaults.notificationBranding,
      ...(orgOverride.notificationBranding ?? {}),
    },
  });
}

export interface DbOrgBrandingRow {
  institute_name: string;
  short_name: string;
  logo_url: string | null;
  favicon_url: string | null;
  primary_color: string;
  secondary_color: string;
  theme_mode: "light" | "dark" | "system";
  login_title: string;
  login_subtitle: string;
  header_tagline: string;
  website_title: string;
  website_description: string;
  footer_text?: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  address: string | null;
  social_links_json: Record<string, string> | null;
  default_locale: "en" | "hi" | "mr";
  available_locales: ("en" | "hi" | "mr")[];
  receipt_footer_text: string;
  report_header_text: string;
  notification_sender_name: string;
  custom_domain: string | null;
}

export function mapDbBrandingToOverride(
  row: DbOrgBrandingRow,
): UpdateOrgBrandingInput {
  return {
    instituteName: row.institute_name,
    shortName: row.short_name,
    logoPath: row.logo_url || undefined,
    faviconPath: row.favicon_url || undefined,
    primaryColor: row.primary_color,
    secondaryColor: row.secondary_color,
    theme: row.theme_mode,
    login: {
      title: row.login_title,
      subtitle: row.login_subtitle,
    },
    headerTagline: row.header_tagline,
    website: {
      title: row.website_title || row.institute_name,
      description: row.website_description,
    },
    footerText: row.footer_text || undefined,
    contact: {
      email: row.contact_email ?? "",
      phone: row.contact_phone ?? "",
      address: row.address ?? "",
    },
    socialLinks: {
      website: row.social_links_json?.website ?? "",
      youtube: row.social_links_json?.youtube ?? "",
      instagram: row.social_links_json?.instagram ?? "",
    },
    defaultLocale: row.default_locale,
    availableLocales: row.available_locales,
    receiptBranding: {
      footerText: row.receipt_footer_text,
    },
    reportBranding: {
      headerText: row.report_header_text,
    },
    notificationBranding: {
      senderName: row.notification_sender_name,
    },
    customDomain: row.custom_domain ?? "",
  };
}
