import type { TopicScoreBreakdown } from "./scoring";

export interface WeakTopicFlag {
  topicId: string;
  subjectId: string;
  accuracyPercent: number;
  attemptedCount: number;
  priority: "high" | "medium";
}

export interface WeakTopicDetectionOptions {
  accuracyThresholdPercent?: number;
  minAttemptedQuestions?: number;
}

/**
 * Identifies topics requiring remedial intervention based on rolling accuracy.
 */
export function detectWeakTopics(
  breakdowns: readonly TopicScoreBreakdown[],
  options: WeakTopicDetectionOptions = {},
): WeakTopicFlag[] {
  const threshold = options.accuracyThresholdPercent ?? 50;
  const minAttempted = options.minAttemptedQuestions ?? 2;

  return breakdowns
    .filter(
      (b) =>
        b.attempted >= minAttempted &&
        b.accuracyPercent < threshold &&
        !b.topicId.startsWith("subject:"),
    )
    .map((b) => ({
      topicId: b.topicId,
      subjectId: b.subjectId,
      accuracyPercent: b.accuracyPercent,
      attemptedCount: b.attempted,
      priority: b.accuracyPercent < 30 ? ("high" as const) : ("medium" as const),
    }))
    .sort((a, b) => a.accuracyPercent - b.accuracyPercent);
}
