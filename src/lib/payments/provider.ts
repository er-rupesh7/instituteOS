export type PaymentProviderCode = "manual";

export interface PaymentSubmissionRequest {
  organizationId: string;
  invoiceId: string;
  studentId: string;
  submittedByUserId: string;
  amountInr: number;
  paymentMethod: "upi" | "bank_transfer" | "cash" | "cheque";
  utrReference?: string | null;
  paymentDate: string;
  proofStoragePath?: string | null;
  notes?: string | null;
  idempotencyKey?: string | null;
}

export interface PaymentSubmissionResult {
  providerCode: PaymentProviderCode;
  initialStatus: "pending_verification";
  requiresAdminVerification: true;
}

export interface PaymentVerificationRequest {
  organizationId: string;
  paymentId: string;
  verifiedByUserId: string;
  decision: "approve" | "reject";
  reason?: string;
}

export interface PaymentProvider {
  readonly code: PaymentProviderCode;
  prepareSubmission(input: PaymentSubmissionRequest): PaymentSubmissionResult;
}

/**
 * Manual offline/UPI/bank payment provider.
 * Never marks a payment as received upon submission; always requires admin verification.
 */
export class ManualPaymentProvider implements PaymentProvider {
  readonly code = "manual" as const;

  prepareSubmission(): PaymentSubmissionResult {
    return {
      providerCode: "manual",
      initialStatus: "pending_verification",
      requiresAdminVerification: true,
    };
  }
}

export function getActivePaymentProvider(): PaymentProvider {
  // Future gateway providers can be selected via env PAYMENT_PROVIDER
  return new ManualPaymentProvider();
}
