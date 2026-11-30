# Architecture Rules

1. **Primary Source of Truth**: Always read `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/PROGRESS.md`, `docs/DECISIONS.md`, and `docs/KNOWN_ISSUES.md` before modifying code.
2. **Preserve Stack**: Next.js App Router, TypeScript strict, Tailwind CSS, shadcn/ui, Supabase (PostgreSQL, Auth, Storage, Realtime), Zod, React Hook Form, TanStack Query, Zustand (only where justified, e.g., exam runner buffer), Recharts, next-intl, Vitest, Playwright.
3. **API-First Consistency**: Keep domain endpoints under `/api/v1/*` with standard envelope `{ success, data, error, meta }` so both PWA and future Expo/React Native clients consume the same contracts.
4. **Domain Purity**: Keep scoring, level assignment, scholarship calculation, weak-topic detection, and fee calculation in pure TypeScript modules under `src/lib/domain/` so they are unit-testable without HTTP or DB mocks.
5. **Incremental Delivery**: Complete one logical slice end-to-end (DB + Validation + API + UI + Tests + Docs) before moving to the next.
6. **Documentation Sync**: Record every milestone, file change, migration, test result, and ADR in `docs/PROGRESS.md`, `docs/DECISIONS.md`, and `docs/KNOWN_ISSUES.md`.
