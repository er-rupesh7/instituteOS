# CoachHub — Architecture Decision Records (ADRs)

## ADR-001: Multi-Tenancy via Shared PostgreSQL Schema + Strict RLS
- **Date**: 2026-12-01
- **Status**: Accepted
- **Context**: CoachHub must serve the founder's coaching academy immediately and onboard thousands of independent institutes with minimal operational overhead.
- **Decision**: Use a shared PostgreSQL schema with a mandatory `organization_id` foreign key on all tenant-owned tables and PostgreSQL Row Level Security (RLS) backed by helper functions (`is_org_member`, `has_org_role`, `is_linked_parent`, `is_super_admin`).
- **Consequences**: Zero per-tenant database provisioning cost; requires strict discipline in every migration and API route to validate `organization_id` membership server-side and never trust client-supplied `org_id`.

## ADR-002: Physical Separation of Examination Answer Keys
- **Date**: 2026-12-01
- **Status**: Accepted
- **Context**: Students take online tests through Supabase-authenticated sessions. Even with column-level care, storing `correct_answer` on the `questions` table risks accidental `select('*')` leakage.
- **Decision**: Store correct answers and explanations in a separate `question_answer_keys` table with RLS policies restricted exclusively to staff (`owner`, `admin`, `teacher`, `super_admin`).
- **Consequences**: Impossible for a student or parent JWT to query answer keys directly; scoring executes strictly server-side using the admin/service-role client inside controlled route handlers.

## ADR-003: Versioned Scholarship & Level Policies with Integrity Gate
- **Date**: 2026-12-01
- **Status**: Accepted
- **Context**: Institutes frequently revise scholarship slabs across admission cycles and must honor the exact policy active when a student took the test, while preventing cheating or automated proctoring false positives from harming students.
- **Decision**: Snapshot `policy_id` and `policy_version` onto every `scholarship_awards` and `student_level_assignments` record. Enforce `proctoring_status IN ('not_required', 'cleared')` before scholarship approval, and prohibit automated penalties from telemetry signals without admin review.
- **Consequences**: Full financial/academic auditability and fair student treatment.

## ADR-004: URL-Prefixed Multilingual Routing (`next-intl`) for `en`, `hi`, `mr`
- **Date**: 2026-12-01
- **Status**: Accepted
- **Context**: `GEMINI.md` requires English, Hindi, and Marathi support across responsive viewports.
- **Decision**: Use `next-intl` with `[locale]` segment (`en` default, `hi`, `mr`) and modular JSON translation dictionaries (`messages/en.json`, `messages/hi.json`, `messages/mr.json`).
- **Consequences**: Clean SSR localization, SEO-friendly public microsites, and easy addition of future regional languages.

## ADR-005: API-First `/api/v1/*` Surface for Future Expo / React Native App
- **Date**: 2026-12-01
- **Status**: Accepted
- **Context**: Phase 1 launches as a responsive PWA, followed by Expo/React Native mobile apps.
- **Decision**: Keep all domain mutations and mobile-consumable endpoints under `/api/v1/*` accepting both Next.js SSR cookies and Bearer Supabase JWTs, returning a uniform JSON envelope.
- **Consequences**: Shared Zod validation and domain logic across Web and future mobile apps without rewriting backend workflows.

## ADR-006: Manual Payment Verification Before Gateway Integration
- **Date**: 2026-12-01
- **Status**: Accepted
- **Context**: Coaching institutes initially collect fees via direct UPI, NEFT/IMPS, cash, and cheques without paying gateway MDR or waiting for gateway KYC.
- **Decision**: Implement `PaymentProvider` (`src/lib/payments/provider.ts`) with `ManualPaymentProvider` as the active provider. Student/parent submissions always enter `pending_verification`, never update invoice balances until an institute `owner` or `admin` explicitly approves them, and store proofs in private `payment-proofs` storage.
- **Consequences**: Zero gateway dependency today, full prevention of fake "I paid" self-approvals, and clean pluggability for future gateway adapters.

## ADR-007: Two-Tier White-Label Branding Precedence
- **Date**: 2026-12-01
- **Status**: Accepted
- **Context**: CoachHub must serve both a multi-tenant SaaS platform and separately branded dedicated institute deployments without code changes.
- **Decision**: Resolve branding with strict precedence `SYSTEM_DEFAULT_BRANDING < config/institute.config.json < organization_branding (DB)`.
- **Consequences**: Dedicated deployments only need JSON + asset replacement, while SaaS tenants customize branding independently in the database.

## ADR-008: Strict Super Admin Separation via `platform_admins`
- **Date**: 2026-12-01
- **Status**: Accepted
- **Context**: An institute owner/admin must never gain access to other institutes' tenants, platform metrics, or SaaS billing controls.
- **Decision**: Enforce Super Admin authorization exclusively via `public.platform_admins` (`resolveSuperAdminContext()` + `is_super_admin()` RLS), completely separate from `organization_memberships`.
- **Consequences**: Compromise or privilege escalation within one tenant cannot leak platform-wide data.

## ADR-009: Institute-First Product Direction (Defer SaaS Sales Website)
- **Date**: 2026-12-01
- **Status**: Accepted
- **Context**: The root website `/` and public auth flows were initially framed as a SaaS product-selling pitch ("Register Your Institute", portal directory cards). The immediate product goal is operating an actual coaching institute end to end while preserving multi-tenant database isolation for future institutes.
- **Decision**: Reassign `/` to represent the configured active coaching institute's full public website, prioritize Student and Parent logins with Management/Staff login as a smaller secondary entry, add the `/management` portal, and defer any SaaS marketing website to a separate later phase.
- **Consequences**: Immediate utility for the flagship coaching academy without sacrificing multi-tenant RLS, white-labeling, or Super Admin governance.
