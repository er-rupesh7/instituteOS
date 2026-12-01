# CoachHub / InstituteOS — Manual Payment System Workflow

> **Current Active Provider**: `manual` (`ManualPaymentProvider` in `src/lib/payments/provider.ts`).
> **Future Gateway Readiness**: Payment gateway integration (Razorpay/Stripe/Cashfree) is intentionally NOT active. The `PaymentProvider` interface allows future gateway adapters without rewriting invoice or ledger logic.

---

## 1. Institute Payment Setup (`institute_payment_settings`)

Each coaching institute configures its own payment instructions independently (`PUT /api/v1/payments/settings` by `owner` or `admin`):
- UPI ID (e.g., `academy@upi`)
- Account Holder Name, Bank Name, Bank Account Number, IFSC Code
- UPI QR code path (optional)
- Custom Payment Instructions
- Accepted methods (`upi`, `bank_transfer`, `cash`, `cheque`)
- Toggle `require_payment_proof` (optional or mandatory screenshot/receipt upload)

---

## 2. End-to-End Student / Parent Payment Lifecycle

```text
Student/Parent views pending invoice + institute UPI/bank details
   │
   ▼  (External payment via UPI/Bank app)
Submits Amount + Method + UTR Reference + Date + Optional Proof
   │
   ▼  POST /api/v1/payments/manual
Creates `fee_payments` row with status = `pending_verification`
(NEVER marks `received`; invoice balance unchanged)
   │
   ▼  Institute Admin checks bank/UPI statement
POST /api/v1/payments/[paymentId]/verify
   ├── Approve ──▶ `status = 'received'` ──▶ Recompute `fee_invoices.paid_amount_inr` & status (`partial` | `paid` | `overpaid`)
   └── Reject  ──▶ `status = 'rejected'` + `rejection_reason` ──▶ Invoice balance unchanged
   │
   ▼
Immutable entry written to `audit_logs`
```

---

## 3. Security & Accounting Guarantees

1. **No Auto-Approval**: Submitting a payment reference strictly inserts `status = 'pending_verification'`, enforced in both `ManualPaymentProvider`, API route logic, and PostgreSQL RLS (`fee_payments_student_parent_insert` requires `status = 'pending_verification' AND verified_by IS NULL`).
2. **Role Separation**: Students, parents, teachers, and counsellors can **never** verify or approve payments (`403 FORBIDDEN`). Only `owner` and `admin` of that exact `organization_id` can approve/reject.
3. **Duplicate Prevention**:
   - Unique partial index `idx_fee_payments_org_utr_unique` rejects duplicate UTR references within an organization.
   - `idempotency_key` prevents accidental double submissions on slow mobile connections.
   - Atomic conditional update (`WHERE id = $1 AND organization_id = $2 AND status = 'pending_verification'`) prevents concurrent duplicate approvals.
4. **Partial Payments & Overpayments**:
   - `computeInvoiceBalance` sums all `received` / `captured` payments for the invoice and computes `pending`, `partial`, `paid`, `overpaid`, or `waived` deterministically.
5. **Private Payment Proofs**:
   - Uploaded directly to private bucket `payment-proofs/{organization_id}/{invoice_id}/...` via short-lived signed upload URL (`POST /api/v1/payments/proof-upload-url`).
   - Viewed only by org `owner`/`admin` or the uploader via short-lived (120s) signed read URL (`GET /api/v1/payments/proof-upload-url?path=...`).
