import { describe, expect, it } from "vitest";
import {
  canVerifyManualPayment,
  computeInvoiceBalance,
  transitionManualPaymentVerification,
} from "./ledger";
import { getActivePaymentProvider } from "./provider";
import { manualPaymentSubmitSchema } from "@/lib/validators";

describe("Manual Payment System & Invoice Ledger", () => {
  it("always initializes manual submissions as pending_verification and requires admin verification", () => {
    const provider = getActivePaymentProvider();
    const prep = provider.prepareSubmission({
      organizationId: "org-1",
      invoiceId: "inv-1",
      studentId: "stu-1",
      submittedByUserId: "usr-1",
      amountInr: 15000,
      paymentMethod: "upi",
      utrReference: "432198765432",
      paymentDate: "2026-12-01",
    });

    expect(prep.providerCode).toBe("manual");
    expect(prep.initialStatus).toBe("pending_verification");
    expect(prep.requiresAdminVerification).toBe(true);
  });

  it("requires UTR reference for UPI and bank transfers, while allowing cash without UTR", () => {
    const upiNoUtr = manualPaymentSubmitSchema.safeParse({
      invoiceId: "11111111-1111-4111-8111-111111111111",
      amountInr: 5000,
      paymentMethod: "upi",
      paymentDate: "2026-12-01",
    });
    expect(upiNoUtr.success).toBe(false);

    const upiWithUtr = manualPaymentSubmitSchema.safeParse({
      invoiceId: "11111111-1111-4111-8111-111111111111",
      amountInr: 5000,
      paymentMethod: "upi",
      utrReference: "UTR987654321",
      paymentDate: "2026-12-01",
    });
    expect(upiWithUtr.success).toBe(true);

    const cashOk = manualPaymentSubmitSchema.safeParse({
      invoiceId: "11111111-1111-4111-8111-111111111111",
      amountInr: 5000,
      paymentMethod: "cash",
      paymentDate: "2026-12-01",
    });
    expect(cashOk.success).toBe(true);
  });

  it("handles pending, partial installments, full payment, overpayment, and waived invoices accurately", () => {
    expect(computeInvoiceBalance(50000, [])).toEqual({
      netAmountInr: 50000,
      totalReceivedInr: 0,
      outstandingBalanceInr: 50000,
      overpaymentInr: 0,
      nextStatus: "pending",
    });

    // Partial installment
    expect(computeInvoiceBalance(50000, [20000])).toEqual({
      netAmountInr: 50000,
      totalReceivedInr: 20000,
      outstandingBalanceInr: 30000,
      overpaymentInr: 0,
      nextStatus: "partial",
    });

    // Multiple installments completing invoice
    expect(computeInvoiceBalance(50000, [20000, 30000])).toEqual({
      netAmountInr: 50000,
      totalReceivedInr: 50000,
      outstandingBalanceInr: 0,
      overpaymentInr: 0,
      nextStatus: "paid",
    });

    // Overpayment
    expect(computeInvoiceBalance(50000, [25000, 30000])).toEqual({
      netAmountInr: 50000,
      totalReceivedInr: 55000,
      outstandingBalanceInr: 0,
      overpaymentInr: 5000,
      nextStatus: "overpaid",
    });

    // 100% scholarship waived
    expect(computeInvoiceBalance(0, [])).toEqual({
      netAmountInr: 0,
      totalReceivedInr: 0,
      outstandingBalanceInr: 0,
      overpaymentInr: 0,
      nextStatus: "waived",
    });
  });

  it("prevents duplicate approvals/rejections and denies non-admin verification", () => {
    expect(canVerifyManualPayment("student")).toBe(false);
    expect(canVerifyManualPayment("parent")).toBe(false);
    expect(canVerifyManualPayment("teacher")).toBe(false);
    expect(canVerifyManualPayment("counsellor")).toBe(false);
    expect(canVerifyManualPayment("admin")).toBe(true);
    expect(canVerifyManualPayment("owner")).toBe(true);

    expect(
      transitionManualPaymentVerification("pending_verification", "approve"),
    ).toEqual({ allowed: true, nextStatus: "received" });

    expect(
      transitionManualPaymentVerification("received", "approve").allowed,
    ).toBe(false);
    expect(
      transitionManualPaymentVerification("rejected", "approve").allowed,
    ).toBe(false);
    expect(
      transitionManualPaymentVerification("received", "reject").allowed,
    ).toBe(false);
  });
});
