import type { StudentLevel } from "@/types/domain";

export interface LevelBand {
  level: StudentLevel;
  minPercent: number;
}

export const DEFAULT_LEVEL_BANDS: readonly LevelBand[] = [
  { level: "A+", minPercent: 90 },
  { level: "A", minPercent: 75 },
  { level: "B", minPercent: 60 },
  { level: "C", minPercent: 40 },
  { level: "D", minPercent: 0 },
];

/**
 * Assigns a student placement level (A+, A, B, C, D) from org-configured bands.
 */
export function assignStudentLevel(
  percentage: number,
  bands: readonly LevelBand[] = DEFAULT_LEVEL_BANDS,
): StudentLevel {
  const sorted = [...bands].sort((a, b) => b.minPercent - a.minPercent);
  for (const band of sorted) {
    if (percentage >= band.minPercent) {
      return band.level;
    }
  }
  return "D";
}
