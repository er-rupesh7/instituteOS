import type { QuestionType } from "@/types/domain";

export interface QuestionOption {
  id: string;
  textMd: string;
}

export type CorrectAnswer =
  | { optionId: string }
  | { optionIds: string[] }
  | { value: number; tolerance?: number };

export type StudentSelectedAnswer =
  | { optionId: string }
  | { optionIds: string[] }
  | { value: number }
  | null
  | undefined;

export interface ScorableQuestion {
  questionId: string;
  subjectId: string;
  topicId: string | null;
  questionType: QuestionType;
  marksPositive: number;
  marksNegative: number;
  correctAnswer: CorrectAnswer;
}

export interface SubmittedAnswerInput {
  questionId: string;
  selectedAnswer: StudentSelectedAnswer;
}

export interface TopicScoreBreakdown {
  topicId: string;
  subjectId: string;
  totalQuestions: number;
  attempted: number;
  correct: number;
  wrong: number;
  accuracyPercent: number;
}

export interface AttemptScoreResult {
  totalMarks: number;
  maxMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  topicBreakdown: TopicScoreBreakdown[];
}

/**
 * Deterministic PRNG (Mulberry32) seeded from a string so a student receives the
 * exact same shuffled order upon page refresh or reconnect.
 */
export function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function deterministicShuffle<T>(items: readonly T[], seed: string): T[] {
  const result = [...items];
  let state = hashSeed(seed);
  const nextRand = () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand() * (i + 1));
    const tmp = result[i]!;
    result[i] = result[j]!;
    result[j] = tmp;
  }
  return result;
}

function isAttempted(answer: StudentSelectedAnswer): boolean {
  if (!answer) return false;
  if ("optionId" in answer) return answer.optionId.trim().length > 0;
  if ("optionIds" in answer) return answer.optionIds.length > 0;
  if ("value" in answer) return Number.isFinite(answer.value);
  return false;
}

function isCorrectAnswer(
  questionType: QuestionType,
  correct: CorrectAnswer,
  selected: StudentSelectedAnswer,
): boolean {
  if (!selected) return false;

  if (questionType === "single_choice") {
    return (
      "optionId" in correct &&
      "optionId" in selected &&
      selected.optionId === correct.optionId
    );
  }

  if (questionType === "multiple_choice") {
    if (!("optionIds" in correct) || !("optionIds" in selected)) return false;
    const expected = new Set(correct.optionIds);
    const chosen = new Set(selected.optionIds);
    if (expected.size !== chosen.size) return false;
    for (const id of expected) {
      if (!chosen.has(id)) return false;
    }
    return true;
  }

  if (questionType === "numerical" || questionType === "integer") {
    if (!("value" in correct) || !("value" in selected)) return false;
    const tolerance =
      questionType === "integer" ? 0 : (correct.tolerance ?? 0.01);
    return Math.abs(selected.value - correct.value) <= tolerance + 1e-9;
  }

  return false;
}

/**
 * Pure server-side evaluation engine. Never runs in browser bundles.
 */
export function evaluateAttempt(
  questions: readonly ScorableQuestion[],
  answers: readonly SubmittedAnswerInput[],
): AttemptScoreResult {
  const answerMap = new Map<string, StudentSelectedAnswer>();
  for (const ans of answers) {
    answerMap.set(ans.questionId, ans.selectedAnswer);
  }

  let totalMarks = 0;
  let maxMarks = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;

  const topicMap = new Map<
    string,
    {
      topicId: string;
      subjectId: string;
      totalQuestions: number;
      attempted: number;
      correct: number;
      wrong: number;
    }
  >();

  for (const q of questions) {
    maxMarks += q.marksPositive;
    const selected = answerMap.get(q.questionId);
    const attempted = isAttempted(selected);

    const topicKey = q.topicId ?? `subject:${q.subjectId}`;
    const topicBucket = topicMap.get(topicKey) ?? {
      topicId: q.topicId ?? topicKey,
      subjectId: q.subjectId,
      totalQuestions: 0,
      attempted: 0,
      correct: 0,
      wrong: 0,
    };
    topicBucket.totalQuestions += 1;

    if (!attempted) {
      unattemptedCount += 1;
    } else {
      topicBucket.attempted += 1;
      if (isCorrectAnswer(q.questionType, q.correctAnswer, selected)) {
        correctCount += 1;
        topicBucket.correct += 1;
        totalMarks += q.marksPositive;
      } else {
        wrongCount += 1;
        topicBucket.wrong += 1;
        totalMarks -= q.marksNegative;
      }
    }

    topicMap.set(topicKey, topicBucket);
  }

  const percentage =
    maxMarks > 0
      ? Math.max(0, Math.round(((totalMarks / maxMarks) * 100) * 100) / 100)
      : 0;

  const topicBreakdown: TopicScoreBreakdown[] = Array.from(
    topicMap.values(),
  ).map((t) => ({
    ...t,
    accuracyPercent:
      t.attempted > 0
        ? Math.round(((t.correct / t.attempted) * 100) * 100) / 100
        : 0,
  }));

  return {
    totalMarks: Math.round(totalMarks * 100) / 100,
    maxMarks: Math.round(maxMarks * 100) / 100,
    percentage,
    correctCount,
    wrongCount,
    unattemptedCount,
    topicBreakdown,
  };
}

/**
 * Computes percentile for a given score among a cohort of scores.
 */
export function computePercentile(
  score: number,
  cohortScores: readonly number[],
): number {
  if (cohortScores.length === 0) return 100;
  const belowOrEqual = cohortScores.filter((s) => s <= score).length;
  return Math.round(((belowOrEqual / cohortScores.length) * 100) * 100) / 100;
}
