# Testing & Verification Rules

1. **Mandatory Checks Before Task Completion**:
   - ESLint (`npm run lint`)
   - TypeScript type checking (`npm run typecheck`)
   - Vitest unit tests (`npm run test`)
   - Playwright E2E / responsive viewport tests (`npm run test:e2e`) when UI or routes change.
2. **Critical Business Logic Coverage**:
   - Exam scoring (`single_choice`, `multiple_choice`, `numerical`, negative marking, deterministic shuffle, deadline enforcement, idempotency).
   - Level assignment (`A+`, `A`, `B`, `C`, `D`) and versioned scholarship calculation + integrity gate.
   - Weak-topic detection & remedial recommendations.
   - Tenant isolation, RBAC permission matrix, consent gating, and webhook signature verification.
3. **Honesty Policy**: Never weaken, skip, or delete tests to force a green build. Report exact command outputs and any environment limitations (such as missing live Supabase/Docker runtime) accurately in `docs/KNOWN_ISSUES.md` and final summaries.
