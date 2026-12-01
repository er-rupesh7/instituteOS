# CoachHub / InstituteOS — Known Issues & Open Items

| ID | Area | Description | Severity | Status | Notes / Mitigation |
|---|---|---|---|---|---|
| KI-001 | Supabase Runtime & Credentials | No Supabase project URL/keys or local Docker Supabase instance are connected in `.env.local` yet. | Medium | Open | Migrations `0001`–`0006`, RLS policies, and `seed.sql` are authored; live PostgreSQL RLS integration tests await connecting Supabase (`docs/SUPABASE_SETUP.md`). |
| KI-002 | Placeholder Teacher & Partial Student/Parent Views | `/teacher` shows static cards; `/student` & `/parent` have live manual payments while Tests/DPPs/Consent/Attendance are summary cards; `/student/exam/[attemptId]` only previews `demo-preview`. | Medium | Open (Phase 3) | Scheduled in Phase 3 (next implementation phase after Phase 2 verification). |
| KI-003 | Fee Receipt PDF / Download | Verified payments update `fee_invoices`, while printable/downloadable PDF receipts in `fee-receipts` are not generated yet. | Low | Open (Phase 4) | Planned alongside Parent Consent & Proctoring Review UIs. |
| KI-004 | Online Payment Gateways | Razorpay/Stripe/Cashfree adapters are intentionally deferred. | Info | Deferred | Manual payment system (`ManualPaymentProvider`) is active. |
