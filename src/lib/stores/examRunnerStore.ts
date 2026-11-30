import { create } from "zustand";

export interface LocalAnswerState {
  selectedAnswer: unknown | null;
  isMarkedForReview: boolean;
  timeSpentSec: number;
  clientSequence: number;
  dirty: boolean;
}

interface ExamRunnerState {
  attemptId: string | null;
  currentIndex: number;
  answers: Record<string, LocalAnswerState>;
  syncStatus: "idle" | "saving" | "saved" | "offline";
  proctoringFailures: number;
  initAttempt: (
    attemptId: string,
    initialAnswers: Record<string, LocalAnswerState>,
  ) => void;
  setCurrentIndex: (index: number) => void;
  setAnswer: (questionId: string, selectedAnswer: unknown | null) => void;
  toggleMarkForReview: (questionId: string) => void;
  markSynced: (questionIds: string[]) => void;
  setSyncStatus: (status: "idle" | "saving" | "saved" | "offline") => void;
}

export const useExamRunnerStore = create<ExamRunnerState>((set) => ({
  attemptId: null,
  currentIndex: 0,
  answers: {},
  syncStatus: "idle",
  proctoringFailures: 0,
  initAttempt: (attemptId, initialAnswers) =>
    set({
      attemptId,
      currentIndex: 0,
      answers: initialAnswers,
      syncStatus: "saved",
    }),
  setCurrentIndex: (currentIndex) => set({ currentIndex }),
  setAnswer: (questionId, selectedAnswer) =>
    set((state) => {
      const prev = state.answers[questionId];
      return {
        answers: {
          ...state.answers,
          [questionId]: {
            selectedAnswer,
            isMarkedForReview: prev?.isMarkedForReview ?? false,
            timeSpentSec: prev?.timeSpentSec ?? 0,
            clientSequence: (prev?.clientSequence ?? 0) + 1,
            dirty: true,
          },
        },
      };
    }),
  toggleMarkForReview: (questionId) =>
    set((state) => {
      const prev = state.answers[questionId];
      return {
        answers: {
          ...state.answers,
          [questionId]: {
            selectedAnswer: prev?.selectedAnswer ?? null,
            isMarkedForReview: !(prev?.isMarkedForReview ?? false),
            timeSpentSec: prev?.timeSpentSec ?? 0,
            clientSequence: (prev?.clientSequence ?? 0) + 1,
            dirty: true,
          },
        },
      };
    }),
  markSynced: (questionIds) =>
    set((state) => {
      const next = { ...state.answers };
      for (const id of questionIds) {
        if (next[id]) {
          next[id] = { ...next[id], dirty: false };
        }
      }
      return { answers: next, syncStatus: "saved" };
    }),
  setSyncStatus: (syncStatus) => set({ syncStatus }),
}));
