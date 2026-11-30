import { describe, expect, it } from "vitest";
import {
  computePercentile,
  deterministicShuffle,
  evaluateAttempt,
  type ScorableQuestion,
} from "./scoring";

describe("Exam Scoring & Shuffle Engine", () => {
  const sampleQuestions: ScorableQuestion[] = [
    {
      questionId: "q1",
      subjectId: "phy",
      topicId: "kinematics",
      questionType: "single_choice",
      marksPositive: 4,
      marksNegative: 1,
      correctAnswer: { optionId: "B" },
    },
    {
      questionId: "q2",
      subjectId: "phy",
      topicId: "kinematics",
      questionType: "multiple_choice",
      marksPositive: 4,
      marksNegative: 2,
      correctAnswer: { optionIds: ["A", "C"] },
    },
    {
      questionId: "q3",
      subjectId: "chem",
      topicId: "mole-concept",
      questionType: "numerical",
      marksPositive: 4,
      marksNegative: 0,
      correctAnswer: { value: 12.5, tolerance: 0.05 },
    },
    {
      questionId: "q4",
      subjectId: "math",
      topicId: "calculus",
      questionType: "integer",
      marksPositive: 4,
      marksNegative: 1,
      correctAnswer: { value: 7 },
    },
  ];

  it("evaluates single, multiple, numerical (with tolerance), and unattempted questions accurately", () => {
    const result = evaluateAttempt(sampleQuestions, [
      { questionId: "q1", selectedAnswer: { optionId: "B" } }, // +4
      { questionId: "q2", selectedAnswer: { optionIds: ["C", "A"] } }, // +4 (order-independent)
      { questionId: "q3", selectedAnswer: { value: 12.52 } }, // +4 (within tolerance 0.05)
      // q4 unattempted -> 0
    ]);

    expect(result.totalMarks).toBe(12);
    expect(result.maxMarks).toBe(16);
    expect(result.percentage).toBe(75);
    expect(result.correctCount).toBe(3);
    expect(result.wrongCount).toBe(0);
    expect(result.unattemptedCount).toBe(1);
  });

  it("applies negative marking on wrong single/multi-choice and ignores wrong numerical with 0 negative", () => {
    const result = evaluateAttempt(sampleQuestions, [
      { questionId: "q1", selectedAnswer: { optionId: "A" } }, // -1
      { questionId: "q2", selectedAnswer: { optionIds: ["A"] } }, // -2 (incomplete multi-choice)
      { questionId: "q3", selectedAnswer: { value: 14 } }, // 0
      { questionId: "q4", selectedAnswer: { value: 8 } }, // -1
    ]);

    expect(result.totalMarks).toBe(-4);
    expect(result.percentage).toBe(0); // clamped at 0%
    expect(result.wrongCount).toBe(4);
  });

  it("produces deterministic shuffle order for the same seed and different order across seeds", () => {
    const items = ["Q1", "Q2", "Q3", "Q4", "Q5", "Q6"];
    const first = deterministicShuffle(items, "attempt-seed-123");
    const replay = deterministicShuffle(items, "attempt-seed-123");
    const other = deterministicShuffle(items, "attempt-seed-999");

    expect(first).toEqual(replay);
    expect(first).toHaveLength(items.length);
    expect(new Set(first)).toEqual(new Set(items));
    expect(first).not.toEqual(other);
  });

  it("computes cohort percentiles accurately", () => {
    expect(computePercentile(80, [40, 60, 80, 95])).toBe(75);
    expect(computePercentile(50, [])).toBe(100);
  });
});
