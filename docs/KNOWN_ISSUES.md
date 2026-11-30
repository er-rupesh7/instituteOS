# CoachHub — Known Issues & Open Items

| ID | Area | Description | Severity | Status | Notes / Mitigation |
|---|---|---|---|---|---|
| KI-001 | Local Supabase Runtime | Docker is not installed/running in the current macOS workspace environment (`docker` command unavailable). | Medium | Open | SQL migrations and RLS policies are authored and validated syntactically, while live PostgreSQL RLS integration execution requires connecting a Supabase project or starting Docker + Supabase CLI locally. |
| KI-002 | External Credentials | Supabase project URL/keys and Razorpay credentials are not yet configured in `.env.local`. | Low | Open | `.env.example` documents all required keys; app gracefully surfaces setup state without crashing public/marketing views and all pure domain/API validation/scoring/leveling/scholarship logic is unit-tested via Vitest. |
