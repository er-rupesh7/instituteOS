import { describe, expect, it } from "vitest";
import { assignStudentLevel } from "./leveling";
import { evaluateScholarship } from "./scholarship";
import { detectWeakTopics } from "./remedial";

describe("Leveling, Scholarship & Remedial Engines", () => {
  it("assigns student levels A+, A, B, C, D across boundary thresholds", () => {
    expect(assignStudentLevel(92)).toBe("A+");
    expect(assignStudentLevel(90)).toBe("A+");
    expect(assignStudentLevel(75)).toBe("A");
    expect(assignStudentLevel(65)).toBe("B");
    expect(assignStudentLevel(40)).toBe("C");
    expect(assignStudentLevel(39.99)).toBe("D");
  });

  it("gates scholarships on evaluated status and integrity-cleared proctoring", () => {
    const slabs = [
      { minPercent: 90, discountPercent: 75, label: "Gold" },
      { minPercent: 80, discountPercent: 50, label: "Silver" },
    ];

    const heldPending = evaluateScholarship({
      percentage: 95,
      attemptStatus: "evaluated",
      proctoringStatus: "pending_review",
      policyId: "pol-1",
      policyVersion: 2,
      slabs,
    });
    expect(heldPending.eligible).toBe(false);
    expect(heldPending.recommendedPercent).toBe(0);

    const flagged = evaluateScholarship({
      percentage: 95,
      attemptStatus: "evaluated",
      proctoringStatus: "flagged",
      policyId: "pol-1",
      policyVersion: 2,
      slabs,
    });
    expect(flagged.eligible).toBe(false);

    const cleared = evaluateScholarship({
      percentage: 91,
      attemptStatus: "evaluated",
      proctoringStatus: "cleared",
      policyId: "pol-1",
      policyVersion: 2,
      slabs,
    });
    expect(cleared.eligible).toBe(true);
    expect(cleared.recommendedPercent).toBe(75);
    expect(cleared.policyVersion).toBe(2);
    expect(cleared.matchedLabel).toBe("Gold");
  });

  it("detects weak topics below accuracy threshold with minimum attempts", () => {
    const weak = detectWeakTopics([
      {
        topicId: "electrostatics",
        subjectId: "phy",
        totalQuestions: 5,
        attempted: 4,
        correct: 1,
        wrong: 3,
        accuracyPercent: 25,
      },
      {
        topicId: "optics",
        subjectId: "phy",
        totalQuestions: 5,
        attempted: 1,
        correct: 0,
        wrong: 1,
        accuracyPercent: 0,
      },
      {
        topicId: "thermodynamics",
        subjectId: "phy",
        totalQuestions: 5,
        attempted: 4,
        correct: 3,
        wrong: 1,
        accuracyPercent: 75,
      },
    ]);

    expect(weak).toHaveLength(1);
    expect(weak[0]?.topicId).toBe("electrostatics");
    expect(weak[0]?.priority).toBe("high");
  });
});
