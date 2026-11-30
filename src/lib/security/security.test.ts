import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { hasPermission } from "@/lib/auth/rbac";
import { verifyRazorpayWebhookSignature } from "@/lib/security/webhook";
import { checkRateLimit, clearRateLimitBucketsForTest } from "@/lib/security/rate-limit";

describe("RBAC & Security Controls", () => {
  it("enforces strict role permissions across student, parent, teacher, and owner", () => {
    expect(hasPermission("student", "attempt:take")).toBe(true);
    expect(hasPermission("student", "questions:write")).toBe(false);
    expect(hasPermission("student", "scholarship:approve")).toBe(false);

    expect(hasPermission("parent", "consent:write")).toBe(true);
    expect(hasPermission("parent", "proctoring:review")).toBe(false);

    expect(hasPermission("teacher", "questions:write")).toBe(true);
    expect(hasPermission("teacher", "fees:manage")).toBe(false);

    expect(hasPermission("owner", "scholarship:approve")).toBe(true);
  });

  it("verifies Razorpay HMAC webhook signatures timing-safely", () => {
    const secret = "whsec_test_secret_123";
    const payload = JSON.stringify({ event: "payment.captured", id: "evt_1" });
    const validSig = crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("hex");

    expect(verifyRazorpayWebhookSignature(payload, validSig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(payload, "deadbeef", secret)).toBe(
      false,
    );
    expect(verifyRazorpayWebhookSignature(payload, null, secret)).toBe(false);
  });

  it("enforces sliding-window rate limits", () => {
    clearRateLimitBucketsForTest();
    const key = "otp:+919876543210";
    expect(checkRateLimit(key, 2, 60_000, 1000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, 2000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, 3000).allowed).toBe(false);
    // After window elapses
    expect(checkRateLimit(key, 2, 60_000, 62_000).allowed).toBe(true);
  });
});
