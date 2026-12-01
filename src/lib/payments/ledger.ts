import type { PlatformRole } from "@/types/domain";

export type InvoiceStatus =
  | "pending"
  | "partial"
  | "paid"
  | "overpaid"
  | "overdue"
  | "waived";

export type FeePaymentStatus =
  | "pending_verification"
  | "received"
  | "rejected"
  | "pending"
  | "captured"
  | "failed"
  | "refunded";

export interface InvoiceBalanceSummary {
  netAmountInr: number;
  totalReceivedInr: number;
  outstandingBalanceInr: number;
  overpaymentInr: number;
  nextStatus: InvoiceStatus;
}

function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * Calculates consistent invoice balance, overpayment, and status from
 * verified received/captured payments only. Pending or rejected submissions
 * NEVER reduce the outstanding balance.
 */
export function computeInvoiceBalance(
  netAmountInr: number,
  verifiedPaymentAmounts: readonly number[],
): InvoiceBalanceSummary {
  const safeNet = Math.max(0, roundMoney(netAmountInr));
  const totalReceivedInr = roundMoney(
    verifiedPaymentAmounts.reduce((acc, val) => acc + Math.max(0, val), 0),
  );

  if (safeNet === 0 && totalReceivedInr === 0) {
    return {
      netAmountInr: 0,
      totalReceivedInr: 0,
      outstandingBalanceInr: 0,
      overpaymentInr: 0,
      nextStatus: "waived",
    };
  }

  const diff = roundMoney(safeNet - totalReceivedInr);
  if (diff > 0) {
    return {
      netAmountInr: safeNet,
      totalReceivedInr,
      outstandingBalanceInr: diff,
      overpaymentInr: 0,
      nextStatus: totalReceivedInr > 0 ? "partial" : "pending",
    };
  }

  if (diff === 0) {
    return {
      netAmountInr: safeNet,
      totalReceivedInr,
      outstandingBalanceInr: 0,
      overpaymentInr: 0,
      nextStatus: "paid",
    };
  }

  return {
    netAmountInr: safeNet,
    totalReceivedInr,
    outstandingBalanceInr: 0,
    overpaymentInr: Math.abs(diff),
    nextStatus: "overpaid",
  };
}

export function canVerifyManualPayment(role: PlatformRole): boolean {
  return role === "owner" || role === "admin";
}

export interface ManualVerificationTransition {
  allowed: boolean;
  nextStatus?: "received" | "rejected";
  errorCode?: string;
  errorMessage?: string;
}

export function transitionManualPaymentVerification(
  currentStatus: FeePaymentStatus,
  decision: "approve" | "reject",
): ManualVerificationTransition {
  if (currentStatus !== "pending_verification") {
    return {
      allowed: false,
      errorCode: "ALREADY_VERIFIED_OR_FINAL",
      errorMessage: `Cannot ${decision} payment in '${currentStatus}' status`,
    };
  }

  return {
    allowed: true,
    nextStatus: decision === "approve" ? "received" : "rejected",
  };
}
