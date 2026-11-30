import { notFound } from "next/navigation";
import {
  ExamRunnerClient,
  type RunnerQuestion,
} from "@/components/modules/ExamRunnerClient";

const PREVIEW_QUESTIONS: RunnerQuestion[] = [
  {
    questionId: "00000000-0000-0000-0000-000000000101",
    questionType: "single_choice",
    stemMd:
      "A projectile is launched at 45 degrees with initial speed 20 m/s (g = 10 m/s²). What is its maximum horizontal range?",
    marksPositive: 4,
    marksNegative: 1,
    options: [
      { id: "A", textMd: "20 m" },
      { id: "B", textMd: "40 m" },
      { id: "C", textMd: "60 m" },
      { id: "D", textMd: "80 m" },
    ],
  },
  {
    questionId: "00000000-0000-0000-0000-000000000102",
    questionType: "single_choice",
    stemMd:
      "Which orbital hybridization corresponds to a tetrahedral molecular geometry such as CH₄?",
    marksPositive: 4,
    marksNegative: 1,
    options: [
      { id: "A", textMd: "sp" },
      { id: "B", textMd: "sp²" },
      { id: "C", textMd: "sp³" },
      { id: "D", textMd: "dsp²" },
    ],
  },
];

export default async function ExamAttemptPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;

  if (attemptId === "demo-preview") {
    return (
      <ExamRunnerClient
        attemptId={attemptId}
        testTitle="Admission Scholarship Test — Exam Runner Preview"
        durationMinutes={45}
        proctoringEnabled={true}
        isPreview={true}
        questions={PREVIEW_QUESTIONS}
      />
    );
  }

  // Live attempts are hydrated from authenticated session /api/v1/attempts/start
  notFound();
}
