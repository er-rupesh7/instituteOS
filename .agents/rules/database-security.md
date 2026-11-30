# Database & Security Rules

1. **Mandatory Tenant Isolation**: Every tenant-owned table MUST include `organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE` and have Row Level Security (RLS) enabled (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
2. **Never Trust Client `org_id`**: Resolve `organization_id` server-side from verified `organization_memberships` for the authenticated user (`auth.uid()`). Reject mismatches with `403 TENANT_MISMATCH`.
3. **Role Enforcement**: Validate role permissions (`super_admin`, `owner`, `admin`, `teacher`, `counsellor`, `student`, `parent`) in both API handlers and PostgreSQL RLS policies.
4. **Exam Security**:
   - Store correct answers exclusively in `question_answer_keys` with staff-only RLS.
   - Use server timestamps (`started_at`, `server_deadline_at`) for exam timers.
   - Score exams strictly on the server; make submission idempotent.
5. **Proctoring & Minors**:
   - Require verified `consent_records` (`camera_proctoring`) before starting proctored tests.
   - Store snapshots and student documents in private Supabase Storage buckets; access only via short-lived signed URLs after authorization checks.
   - Never automatically penalize students solely from automated proctoring telemetry.
6. **Audit & Payments**:
   - Write immutable `audit_logs` for role changes, consent actions, proctoring reviews, scholarship approvals/overrides, and fee adjustments.
   - Verify payment webhook HMAC signatures using timing-safe comparison and enforce idempotency.
