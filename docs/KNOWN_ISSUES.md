# CoachHub / InstituteOS — Known Issues & Open Items

| ID | Area | Description | Severity | Status | Notes / Mitigation |
|---|---|---|---|---|---|
| KI-001 | Supabase Runtime & Credentials | No Supabase project URL/keys or local Docker Supabase instance are connected in `.env.local` yet. | Medium | Open | All 5 SQL migrations (`supabase/migrations/*.sql`), RLS policies, storage bucket policies, and `supabase/seed.sql` are authored; app surfaces clear setup notices when unconfigured. Live PostgreSQL integration & RLS tests await connecting Supabase (`docs/SUPABASE_SETUP.md`). |
| KI-002 | Payment Gateway Adapters | Online payment gateways (Razorpay/Stripe/Cashfree) are intentionally not integrated yet. | Info | Deferred | Manual payment system (`ManualPaymentProvider`) is active; future gateway providers plug into `src/lib/payments/provider.ts`. |
| KI-003 | Full Portal CRUD Forms | Teacher question/test/DPP forms and Parent consent submission UI forms are currently exposed via `/api/v1/*` routes and portal overview cards rather than full interactive browser forms. | Low | Planned | Manual payment submission, admin payment verification, white-label branding settings, student admission, fee invoice creation, and Super Admin institute provisioning UIs are implemented and wired. |
