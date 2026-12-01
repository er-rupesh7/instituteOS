# CoachHub / InstituteOS — White-Label Branding Guide

CoachHub supports two complementary branding modes using a single codebase:
1. **Separately Branded Deployment Mode**: Configure `config/institute.config.json` and swap logo/favicon files without modifying any React components.
2. **Multi-Tenant SaaS Mode**: Each organization stores its own overrides in `public.organization_branding` (managed in `/admin` → *White-Label Branding* or `PUT /api/v1/branding`).

---

## 1. Configuration Precedence

Effective branding is resolved cleanly by `src/lib/branding/resolver.ts` in strict order:

```text
SYSTEM_DEFAULT_BRANDING  <  config/institute.config.json  <  organization_branding (DB row for org_id)
```

One institute's branding overrides are never merged into or exposed to another institute.

---

## 2. Deployment Configuration (`config/institute.config.json`)

Validated against `instituteBrandingSchema` (`src/lib/branding/schema.ts`):

| Field | Purpose | Example |
|---|---|---|
| `instituteName` | Full display name in header, metadata, receipts | `"Apex Science Academy"` |
| `shortName` | Compact badge/sidebar label | `"Apex"` |
| `logoPath` | Path or URL to institute logo | `"/icon.svg"` |
| `faviconPath` | Browser tab icon path | `"/icon.svg"` |
| `primaryColor` | 6-digit hex accent color (`--brand-primary`) | `"#1d4ed8"` |
| `secondaryColor` | 6-digit hex secondary color (`--brand-secondary`) | `"#0f172a"` |
| `theme` | `"light" | "dark" | "system"` | `"light"` |
| `login.title` / `subtitle` | Staff & student sign-in header copy | `"Apex Portal Sign In"` |
| `headerTagline` | Tagline under brand name | `"NEET • JEE • Foundation"` |
| `website.title` / `description` | HTML `<title>` and SEO description | `"Apex Academy Portal"` |
| `contact` | `email`, `phone`, `address` | `"admissions@apex.in"` |
| `socialLinks` | `website`, `youtube`, `instagram` | `"https://apex.in"` |
| `defaultLocale` / `availableLocales` | `"en"`, `"hi"`, `"mr"` | `["en", "hi", "mr"]` |
| `receiptBranding.footerText` | Footer printed on fee receipts | `"Valid computer receipt"` |
| `reportBranding.headerText` | Title on student progress reports | `"Term Progress Report"` |
| `notificationBranding.senderName` | Outgoing notification sender label | `"Apex Academic Office"` |
| `customDomain` | Custom domain mapping for future DNS routing | `"portal.apexacademy.in"` |

You can point to an alternate config file via `INSTITUTE_CONFIG_PATH` in `.env.local`.

---

## 3. Rebranding a Dedicated Deployment in 2 Steps

1. Replace `public/icon.svg` (or add `public/logo.png` and point `logoPath` / `faviconPath` to it).
2. Update `config/institute.config.json` with the institute's name, colors, contact details, and copy.
3. Restart/redeploy — no TypeScript or JSX edits required.
