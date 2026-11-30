import type { AttemptStatus, ProctoringStatus } from "@/types/domain";

export interface ScholarshipSlab {
  minPercent: number;
  discountPercent: number;
  label: string;
}

export interface ScholarshipEvaluationInput {
  percentage: number;
  attemptStatus: AttemptStatus;
  proctoringStatus: ProctoringStatus;
  policyId: string;
  policyVersion: number;
  slabs: readonly ScholarshipSlab[];
}

export interface ScholarshipEvaluationResult {
  eligible: boolean;
  reasonIfIneligible?: string;
  policyId: string;
  policyVersion: number;
  recommendedPercent: number;
  matchedLabel: string | null;
}

/**
 * Evaluates scholarship eligibility and discount percentage using an immutable
 * policy version. Requires evaluated status AND cleared/not_required proctoring.
 * Never penalizes automatically from telemetry without explicit admin review.
 */
export function evaluateScholarship(
  input: ScholarshipEvaluationInput,
): ScholarshipEvaluationResult {
  if (input.attemptStatus !== "evaluated") {
    return {
      eligible: false,
      reasonIfIneligible: "Attempt must be fully evaluated first",
      policyId: input.policyId,
      policyVersion: input.policyVersion,
      recommendedPercent: 0,
      matchedLabel: null,
    };
  }

  if (
    input.proctoringStatus !== "not_required" &&
    input.proctoringStatus !== "cleared"
  ) {
    return {
      eligible: false,
      reasonIfIneligible:
        input.proctoringStatus === "pending_review"
          ? "Held pending human proctoring review"
          : "Attempt integrity flagged during review",
      policyId: input.policyId,
      policyVersion: input.policyVersion,
      recommendedPercent: 0,
      matchedLabel: null,
    };
  }

  const sortedSlabs = [...input.slabs].sort(
    (a, b) => b.minPercent - a.minPercent,
  );

  for (const slab of sortedSlabs) {
    if (input.percentage >= slab.minPercent) {
      return {
        eligible: true,
        policyId: input.policyId,
        policyVersion: input.policyVersion,
        recommendedPercent: Math.min(100, Math.max(0, slab.discountPercent)),
        matchedLabel: slab.label,
      };
    }
  }

  return {
    eligible: true,
    policyId: input.policyId,
    policyVersion: input.policyVersion,
    recommendedPercent: 0,
    matchedLabel: null,
  };
}
