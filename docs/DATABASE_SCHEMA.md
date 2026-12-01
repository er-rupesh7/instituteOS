# CoachHub — Multi-Tenant PostgreSQL Database Schema

> **Engine**: PostgreSQL 15+ (Supabase)
> **Isolation Strategy**: Shared schema with mandatory `organization_id` on every tenant-owned table + strict Row Level Security (RLS).

---

## 1. Design Principles

1. **Tenant Key Everywhere**: Every tenant-owned table has `organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE`, indexed for fast tenant filtering (`idx_<table>_org`).
2. **Server-Authoritative Timestamps**: `created_at` and `updated_at` default to `now()` in UTC. Exam deadlines (`server_deadline_at`), consent timestamps, and payment settlements are computed server-side.
3. **Answer Key Isolation**: Correct answers are stored in `question_answer_keys`, separate from `questions`, with RLS permitting **only** `owner`, `admin`, `teacher`, and `super_admin` (never `student` or `parent`).
4. **Immutable Snapshots for Auditability**: `scholarship_awards` records `policy_id` and `policy_version`; `fee_invoices` records fee snapshot lines; `audit_logs` is append-only.
5. **Private Storage Paths**: Storage object paths follow `<org_id>/<domain>/<entity_id>/<filename>` inside private buckets (`proctoring-snapshots`, `student-documents`, `receipts`).

---

## 2. Entity Groups & Tables

### Group A: Platform & SaaS Billing
- `platform_admins`: (`user_id` PK -> `auth.users`, `email`, `is_active`, `created_at`)
- `platform_settings`: (`key` PK, `value_json`, `description`, `updated_by`, `updated_at`) — **Super Admin only RLS**
- `saas_plans`: (`id`, `code` unique, `name`, `price_monthly_inr`, `price_yearly_inr`, `max_students`, `max_storage_gb`, `features_json`, `is_active`)
- `saas_subscriptions`: (`id`, `organization_id` unique, `plan_id`, `status` [`trialing|active|past_due|canceled`], `current_period_start`, `current_period_end`, `gateway_subscription_id`, `created_at`)

### Group B: Organizations, White-Label Branding, Branches & RBAC
- `organizations`: (`id`, `name`, `slug` unique, `custom_domain` unique null, `logo_url`, `primary_color`, `default_locale` [`en|hi|mr`], `timezone`, `status` [`active|suspended`], `settings_json`, `created_at`, `updated_at`)
- `organization_branding`: (`organization_id` PK -> `organizations`, `institute_name`, `short_name`, `logo_url`, `favicon_url`, `primary_color`, `secondary_color`, `theme_mode`, `login_title`, `login_subtitle`, `header_tagline`, `website_title`, `website_description`, `contact_email`, `contact_phone`, `address`, `social_links_json`, `default_locale`, `available_locales`, `receipt_footer_text`, `report_header_text`, `notification_sender_name`, `custom_domain` unique, `updated_by`, `updated_at`)
- `branches`: (`id`, `organization_id`, `name`, `code`, `address`, `city`, `phone`, `is_default`, `created_at`)
- `academic_sessions`: (`id`, `organization_id`, `name`, `starts_on`, `ends_on`, `is_current`, `created_at`)
- `profiles`: (`id` PK -> `auth.users`, `full_name`, `phone`, `email`, `preferred_locale`, `avatar_url`, `created_at`, `updated_at`)
- `organization_memberships`: (`id`, `organization_id`, `user_id` -> `profiles`, `branch_id` null, `role` [`owner|director|admin|management|teacher|counsellor|student|parent`], `status` [`active|invited|suspended`], `created_at`, unique `(organization_id, user_id, role)`)

### Group C: Public Institute Website CMS, Leads CRM & Consent
- `website_pages`: (`id`, `organization_id`, `slug`, `title`, `content_json`, `seo_json`, `is_published`, `updated_by`, `updated_at`, unique `(organization_id, slug)`)
- `website_page_versions`: (`id`, `organization_id`, `page_id` -> `website_pages`, `version_number`, `status` [`draft|published|archived`], `sections_json`, `change_summary`, `created_by`, `published_by`, `published_at`, `created_at`, unique `(page_id, version_number)`)
- `public_courses`: (`id`, `organization_id`, `title`, `target_exam`, `eligibility`, `batch_schedule`, `fee_summary`, `highlights_json`, `display_order`, `is_published`, `created_at`, `updated_at`)
- `faculty_members`: (`id`, `organization_id`, `full_name`, `designation`, `subject_specialty`, `qualification`, `experience_years`, `photo_url`, `bio`, `display_order`, `is_published`, `created_at`, `updated_at`)
- `topper_achievements`: (`id`, `organization_id`, `student_id`, `student_name`, `exam_name`, `rank_or_score`, `achievement_year`, `photo_url`, `quote`, `publication_consent_granted`, `consent_record_id`, `display_order`, `is_published`, `created_at`, `updated_at`) — `CHECK (NOT is_published OR publication_consent_granted = true)`
- `testimonials`: (`id`, `organization_id`, `author_name`, `author_role` [`student|parent`], `cohort_label`, `quote`, `rating`, `publication_consent_granted`, `is_published`, `created_at`) — `CHECK (NOT is_published OR publication_consent_granted = true)`
- `announcements`: (`id`, `organization_id`, `title`, `summary`, `category` [`admission|scholarship|upcoming_test|general`], `cta_label`, `cta_href`, `starts_at`, `expires_at`, `is_published`, `created_at`)
- `leads`: (`id`, `organization_id`, `branch_id`, `full_name`, `phone`, `email`, `guardian_name`, `guardian_phone`, `interested_course`, `target_exam`, `current_class`, `source`, `stage` [`new|contacted|test_scheduled|test_taken|offered|enrolled|lost`], `tracking_code`, `assigned_to`, `notes`, `converted_student_id`, `created_at`, `updated_at`)
- `lead_activities`: (`id`, `organization_id`, `lead_id`, `actor_id`, `activity_type`, `summary`, `next_follow_up_at`, `created_at`)
- `students`: (`id`, `organization_id`, `user_id` null -> `profiles`, `branch_id`, `admission_no`, `full_name`, `phone`, `dob`, `is_minor`, `target_exam`, `current_level` [`A+|A|B|C|D`], `status` [`prospect|enrolled|inactive`], `created_at`, `updated_at`)
- `guardians`: (`id`, `organization_id`, `user_id` null -> `profiles`, `full_name`, `phone`, `email`, `relationship`, `created_at`)
- `student_guardians`: (`id`, `organization_id`, `student_id`, `guardian_id`, `is_primary`, `created_at`, unique `(student_id, guardian_id)`)
- `consent_records`: (`id`, `organization_id`, `student_id`, `guardian_id`, `consent_type` [`camera_proctoring|data_processing|terms`], `policy_version`, `status` [`granted|revoked`], `verification_method` [`otp|checkbox_signed`], `ip_address`, `user_agent`, `granted_at`, `revoked_at`)

### Group D: Question Bank, Tests, Attempts & Proctoring
- `subjects`: (`id`, `organization_id`, `name`, `code`, unique `(organization_id, code)`)
- `topics`: (`id`, `organization_id`, `subject_id`, `parent_topic_id`, `name`, `chapter_name`)
- `questions`: (`id`, `organization_id`, `subject_id`, `topic_id`, `question_type` [`single_choice|multiple_choice|numerical|integer`], `difficulty` [`easy|medium|hard`], `stem_md`, `options_json` [array of `{id, text_md}` without answer flag], `marks_positive`, `marks_negative`, `tags`, `created_by`, `is_active`, `created_at`)
- `question_answer_keys`: (`question_id` PK -> `questions`, `organization_id`, `correct_answer_json`, `explanation_md`, `updated_at`) — **Strictly staff-only RLS!**
- `tests`: (`id`, `organization_id`, `academic_session_id`, `title`, `test_type` [`admission|scholarship|practice|mock|remedial`], `duration_minutes`, `starts_at`, `ends_at`, `shuffle_questions`, `shuffle_options`, `proctoring_enabled`, `snapshot_interval_sec`, `max_tab_switches`, `status` [`draft|published|closed`], `created_by`, `created_at`)
- `test_sections`: (`id`, `organization_id`, `test_id`, `subject_id`, `title`, `sort_order`, `marks_positive_override`, `marks_negative_override`)
- `test_questions`: (`id`, `organization_id`, `test_id`, `section_id`, `question_id`, `sort_order`, `marks_positive`, `marks_negative`, unique `(test_id, question_id)`)
- `test_attempts`: (`id`, `organization_id`, `test_id`, `student_id`, `status` [`not_started|in_progress|submitted|evaluated|invalidated`], `proctoring_status` [`not_required|pending_review|cleared|flagged`], `shuffle_seed`, `started_at`, `server_deadline_at`, `submitted_at`, `evaluated_at`, `integrity_risk_score`, `reviewed_by`, `review_notes`, unique `(test_id, student_id)`)
- `attempt_answers`: (`id`, `organization_id`, `attempt_id`, `question_id`, `selected_answer_json`, `is_marked_for_review`, `time_spent_sec`, `client_sequence`, `updated_at`, unique `(attempt_id, question_id)`)
- `attempt_results`: (`id`, `organization_id`, `attempt_id` unique, `student_id`, `test_id`, `total_marks`, `max_marks`, `percentage`, `correct_count`, `wrong_count`, `unattempted_count`, `percentile`, `rank`, `topic_breakdown_json`, `created_at`)
- `proctoring_events`: (`id`, `organization_id`, `attempt_id`, `event_type`, `severity`, `metadata_json`, `occurred_at`)
- `proctoring_snapshots`: (`id`, `organization_id`, `attempt_id`, `storage_path`, `captured_at`, `upload_status`, `retention_expires_at`)

### Group E: Leveling, Scholarships & Remedial Support
- `level_policies`: (`id`, `organization_id`, `name`, `version_number`, `bands_json` [`A+,A,B,C,D` thresholds], `is_active`, `created_at`)
- `student_level_assignments`: (`id`, `organization_id`, `student_id`, `attempt_id`, `policy_id`, `policy_version`, `assigned_level`, `assigned_by`, `reason`, `created_at`)
- `scholarship_policies`: (`id`, `organization_id`, `name`, `version_number`, `slabs_json`, `is_active`, `published_at`, `created_by`)
- `scholarship_awards`: (`id`, `organization_id`, `student_id`, `attempt_id`, `policy_id`, `policy_version`, `recommended_percent`, `approved_percent`, `status` [`pending_approval|approved|adjusted|rejected`], `approved_by`, `reason`, `created_at`, `updated_at`)
- `student_weak_topics`: (`id`, `organization_id`, `student_id`, `topic_id`, `rolling_accuracy`, `attempts_count`, `status` [`identified|in_remedial|resolved`], `updated_at`, unique `(student_id, topic_id)`)
- `remedial_plans`: (`id`, `organization_id`, `student_id`, `mentor_id`, `title`, `weak_topic_ids`, `recommended_dpp_ids`, `target_retest_date`, `status` [`active|completed|cancelled`], `notes`, `created_at`, `updated_at`)

### Group F: Batches, Attendance, DPPs, Fees & Notifications
- `batches`: (`id`, `organization_id`, `branch_id`, `academic_session_id`, `name`, `course_name`, `target_level`, `capacity`, `primary_teacher_id`, `schedule_json`, `created_at`)
- `batch_enrollments`: (`id`, `organization_id`, `batch_id`, `student_id`, `enrolled_on`, `status` [`active|transferred|withdrawn`], unique `(batch_id, student_id)`)
- `attendance_sessions`: (`id`, `organization_id`, `batch_id`, `session_date`, `marked_by`, `created_at`, unique `(batch_id, session_date)`)
- `attendance_records`: (`id`, `organization_id`, `session_id`, `student_id`, `status` [`present|absent|late|excused`], `remarks`, unique `(session_id, student_id)`)
- `dpps`: (`id`, `organization_id`, `batch_id`, `topic_id`, `title`, `target_level`, `question_ids`, `due_date`, `created_by`, `created_at`)
- `dpp_submissions`: (`id`, `organization_id`, `dpp_id`, `student_id`, `answers_json`, `score`, `max_score`, `submitted_at`, unique `(dpp_id, student_id)`)
- `institute_payment_settings`: (`organization_id` PK -> `organizations`, `upi_id`, `account_holder_name`, `bank_account_number`, `ifsc_code`, `bank_name`, `upi_qr_storage_path`, `payment_instructions`, `accepted_methods`, `require_payment_proof`, `is_active`, `updated_by`, `updated_at`)
- `fee_plans`: (`id`, `organization_id`, `name`, `course_name`, `total_amount_inr`, `installments_json`, `is_active`, `created_at`)
- `fee_invoices`: (`id`, `organization_id`, `student_id`, `invoice_number`, `title`, `fee_plan_id`, `scholarship_award_id`, `gross_amount_inr`, `discount_amount_inr`, `net_amount_inr`, `paid_amount_inr`, `due_date`, `status` [`pending|partial|paid|overpaid|overdue|waived`], `created_at`)
- `fee_payments`: (`id`, `organization_id`, `invoice_id`, `student_id`, `amount_inr`, `payment_method` [`upi|bank_transfer|cash|cheque|razorpay`], `provider_code` [`manual`], `utr_reference`, `payment_date`, `proof_storage_path`, `submitted_by`, `submitted_at`, `verified_by`, `verified_at`, `rejection_reason`, `notes`, `idempotency_key`, `gateway_payment_id`, `gateway_event_id` unique null, `status` [`pending_verification|received|rejected|pending|captured|failed|refunded`], `receipt_path`, `created_at`) — unique partial index on `(organization_id, lower(utr_reference))` prevents duplicate UTR submissions!
- `notifications`: (`id`, `organization_id`, `recipient_user_id`, `channel` [`in_app|email|sms|whatsapp`], `template_code`, `title`, `body`, `payload_json`, `status` [`queued|sent|failed|read`], `read_at`, `created_at`)
- `audit_logs`: (`id`, `organization_id`, `actor_user_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `before_json`, `after_json`, `ip_address`, `created_at`)

---

## 3. Entity Relationship Diagram

```mermaid
erDiagram
  organizations ||--o| organization_branding : has
  organizations ||--o| institute_payment_settings : configures
  organizations ||--o{ public_courses : showcases
  organizations ||--o{ faculty_members : profiles
  organizations ||--o{ topper_achievements : celebrates
  organizations ||--o{ testimonials : publishes
  organizations ||--o{ announcements : broadcasts
  organizations ||--o| saas_subscriptions : subscribes
  saas_plans ||--o{ saas_subscriptions : defines
  organizations ||--o{ organization_memberships : scopes
  profiles ||--o{ organization_memberships : holds
  organizations ||--o{ students : enrolls
  students ||--o{ student_guardians : links
  guardians ||--o{ student_guardians : supervises
  students ||--o{ consent_records : requires
  organizations ||--o{ questions : owns
  questions ||--|| question_answer_keys : isolates
  tests ||--o{ test_attempts : generates
  students ||--o{ test_attempts : takes
  test_attempts ||--o| attempt_results : scores
  test_attempts ||--o| scholarship_awards : qualifies
  students ||--o{ fee_invoices : owes
  fee_invoices ||--o{ fee_payments : receives
```

## 4. Storage Buckets & RLS Policies

| Bucket | Public | Path Format | Access Rules |
|---|---|---|---|
| `payment-proofs` | `false` | `<org_id>/<invoice_id>/<file>` | Org member upload; org `owner`/`admin` or original uploader read via short-lived signed URL |
| `proctoring-snapshots` | `false` | `<org_id>/<attempt_id>/<file>` | Org student upload; org `owner`/`admin` read only |
| `student-documents` | `false` | `<org_id>/<student_id>/<file>` | Org `owner`/`admin`/`counsellor` or uploader read |
| `fee-receipts` | `false` | `<org_id>/<invoice_id>/<file>` | Server-generated receipts accessed via authorized signed URLs |
| `branding-assets` | `true` | `<org_id>/<asset>` | Public read; org `owner`/`admin` write |

---

## 5. Implementation, Migration & Verification Matrix (Honest Status)

> This matrix separates schema design from repository SQL artifacts and live PostgreSQL execution so documentation never overclaims unverified runtime state.

| Layer | Current Repository State | Details |
|---|---|---|
| **1. Designed Schema** | Complete for MVP + CMS + Manual Payments | 6 entity groups spanning Platform/Super Admin, Multi-Tenant Organizations/RBAC, Public Website CMS, Leads/Consent/Students, Question Bank/Tests/Proctoring, Attendance/DPPs/Fees/Audit. |
| **2. Migration Files Created** | 7 SQL migrations + 1 seed file authored | `202612010001_core_tenancy_rbac.sql`, `202612010002_crm_consent_students.sql`, `202612010003_assessment_proctoring.sql`, `202612010004_leveling_scholarships_academics_fees.sql`, `202612010005_manual_payments_branding_superadmin.sql`, `202612010006_institute_public_cms_and_hardening.sql`, `202612010007_local_diagnostics_rpc.sql`, and `supabase/seed.sql`. |
| **3. Migrations Applied to Live DB** | Pending Supabase CLI / SQL push or inspector confirmation | Apply `0001`–`0007` against your linked Supabase project (`supabase db push`) and verify live via the local-only Developer Control Center at `/__local/diagnostics`. |
| **4. Live DB Features Verified** | Mocked/Contract-verified in Vitest; Live DB pending | `0007` adds `public.get_schema_diagnostics()` (`SECURITY DEFINER`, revoked from `PUBLIC`/`anon`/`authenticated`, granted exclusively to `service_role`) to inspect live tables, columns, indexes, RLS status, policy counts, bucket metadata, and aggregate row counts without exposing PII or secrets. |
