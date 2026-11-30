# Coding Standards

1. **TypeScript Strict Mode**: `"strict": true`, `"noUncheckedIndexedAccess": true`. Never use `any` unless strictly justified and documented.
2. **Shared Validation**: Define Zod schemas once in `src/lib/validators/` and reuse them in both React Hook Form (`@hookform/resolvers/zod`) and API Route Handlers.
3. **Zero Fake Business Logic**: Never return hardcoded mock data from production endpoints or claim a feature is complete without DB/API integration.
4. **Clean Separation**:
   - `src/app/` — Routing, Server Components, Route Handlers (thin transport layer).
   - `src/lib/domain/` — Pure business rules.
   - `src/lib/services/` — Server-side DB orchestration & audit logging.
   - `src/components/` — Accessible, reusable UI components.
5. **Error & Async State Handling**: Every async UI view must handle loading, empty, error, and success states cleanly without leaking raw stack traces or database errors to clients.
6. **No Secret Leakage**: Never import `src/lib/supabase/admin.ts` or server-only env vars into Client Components.
