"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Clock, ShieldCheck, Wifi, WifiOff } from "lucide-react";
import { useExamRunnerStore } from "@/lib/stores/examRunnerStore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export interface RunnerQuestion {
  questionId: string;
  questionType: "single_choice" | "multiple_choice" | "numerical" | "integer";
  stemMd: string;
  marksPositive: number;
  marksNegative: number;
  options: { id: string; textMd: string }[];
}

interface ExamRunnerClientProps {
  attemptId: string;
  testTitle: string;
  serverDeadlineIso?: string;
  durationMinutes?: number;
  proctoringEnabled: boolean;
  isPreview?: boolean;
  questions: RunnerQuestion[];
}

export function ExamRunnerClient({
  attemptId,
  testTitle,
  serverDeadlineIso,
  durationMinutes = 45,
  proctoringEnabled,
  isPreview = false,
  questions,
}: ExamRunnerClientProps) {
  const t = useTranslations("exam");
  const {
    currentIndex,
    answers,
    syncStatus,
    initAttempt,
    setCurrentIndex,
    setAnswer,
    toggleMarkForReview,
    markSynced,
    setSyncStatus,
  } = useExamRunnerStore();

  const [deadlineMs] = useState<number>(() =>
    serverDeadlineIso
      ? Date.parse(serverDeadlineIso)
      : Date.now() + durationMinutes * 60_000,
  );

  const [remainingSec, setRemainingSec] = useState<number>(
    durationMinutes * 60,
  );
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  useEffect(() => {
    const storedRaw =
      typeof window !== "undefined"
        ? window.localStorage.getItem(`coachhub_attempt_${attemptId}`)
        : null;
    const restored = storedRaw
      ? (JSON.parse(storedRaw) as Record<string, never>)
      : {};
    initAttempt(attemptId, restored);
  }, [attemptId, initAttempt]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        `coachhub_attempt_${attemptId}`,
        JSON.stringify(answers),
      );
    }
  }, [attemptId, answers]);

  useEffect(() => {
    const updateRemaining = () => {
      const diff = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [deadlineMs]);

  // Autosave dirty answers every 5 seconds when not in preview mode
  useEffect(() => {
    if (isPreview) return;
    const interval = setInterval(async () => {
      const dirtyEntries = Object.entries(answers).filter(([, v]) => v.dirty);
      if (dirtyEntries.length === 0) return;

      setSyncStatus("saving");
      try {
        const res = await fetch(`/api/v1/attempts/${attemptId}/answers`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            answers: dirtyEntries.map(([questionId, state]) => ({
              questionId,
              selectedAnswer: state.selectedAnswer,
              isMarkedForReview: state.isMarkedForReview,
              timeSpentSec: state.timeSpentSec,
              clientSequence: state.clientSequence,
            })),
          }),
        });
        if (res.ok) {
          markSynced(dirtyEntries.map(([id]) => id));
        } else {
          setSyncStatus("offline");
        }
      } catch {
        setSyncStatus("offline");
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [attemptId, answers, isPreview, markSynced, setSyncStatus]);

  // Tab switch & visibility telemetry (never auto-penalizes)
  useEffect(() => {
    if (!proctoringEnabled || isPreview) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        void fetch("/api/v1/proctoring/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attemptId,
            eventType: "tab_switch",
            severity: 2,
            metadata: { at: new Date().toISOString() },
          }),
        }).catch(() => undefined);
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [attemptId, proctoringEnabled, isPreview]);

  const currentQuestion = questions[currentIndex];
  const currentAnswer = currentQuestion
    ? answers[currentQuestion.questionId]
    : undefined;

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;

  async function handleSubmit() {
    if (isPreview) {
      setSubmittedMessage(
        "Preview mode: In a live student session, this triggers idempotent server-side scoring and level assignment.",
      );
      return;
    }

    const res = await fetch(`/api/v1/attempts/${attemptId}/submit`, {
      method: "POST",
    });
    const json = (await res.json()) as {
      success: boolean;
      data?: { result?: { total_marks: number; max_marks: number; percentage: number } };
      error?: { message: string };
    };

    if (res.ok && json.success) {
      setSubmittedMessage(
        `Submitted! Server Score: ${json.data?.result?.total_marks ?? 0}/${json.data?.result?.max_marks ?? 0} (${json.data?.result?.percentage ?? 0}%)`,
      );
    } else {
      setSubmittedMessage(json.error?.message ?? "Submission failed");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white px-3 py-2.5 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-slate-900 sm:text-base">
              {testTitle}
            </h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
              {syncStatus === "offline" ? (
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <WifiOff className="h-3.5 w-3.5" /> {t("offlineBuffered")}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <Wifi className="h-3.5 w-3.5" />{" "}
                  {syncStatus === "saving" ? t("saving") : t("autosaved")}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-sm font-bold text-blue-800">
              <Clock className="h-4 w-4" />
              <span>
                {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
              </span>
            </div>
            <Button size="sm" onClick={handleSubmit}>
              {t("submitTest")}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-4 px-3 py-4 sm:px-6 lg:grid-cols-12">
        {proctoringEnabled ? (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 lg:col-span-12">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{t("proctorNotice")}</span>
          </div>
        ) : null}

        {submittedMessage ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800 lg:col-span-12">
            {submittedMessage}
          </div>
        ) : null}

        <div className="lg:col-span-8">
          {currentQuestion ? (
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    Question {currentIndex + 1} of {questions.length}
                  </CardTitle>
                  <Badge variant="neutral">
                    +{currentQuestion.marksPositive} / -
                    {currentQuestion.marksNegative}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm leading-relaxed text-slate-900 sm:text-base">
                  {currentQuestion.stemMd}
                </p>

                <div className="space-y-2.5">
                  {currentQuestion.options.map((opt) => {
                    const selectedObj = currentAnswer?.selectedAnswer as
                      | { optionId?: string }
                      | undefined;
                    const isSelected = selectedObj?.optionId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setAnswer(currentQuestion.questionId, {
                            optionId: opt.id,
                          })
                        }
                        className={`flex min-h-12 w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors ${
                          isSelected
                            ? "border-blue-600 bg-blue-50 text-blue-900"
                            : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                            isSelected
                              ? "border-blue-700 bg-blue-700 text-white"
                              : "border-slate-300 text-slate-600"
                          }`}
                        >
                          {opt.id}
                        </span>
                        <span>{opt.textMd}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      toggleMarkForReview(currentQuestion.questionId)
                    }
                  >
                    <AlertTriangle className="h-4 w-4" />
                    {currentAnswer?.isMarkedForReview
                      ? "Marked"
                      : t("markForReview")}
                  </Button>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={currentIndex === 0}
                      onClick={() => setCurrentIndex(currentIndex - 1)}
                    >
                      {t("previous")}
                    </Button>
                    <Button
                      size="sm"
                      disabled={currentIndex >= questions.length - 1}
                      onClick={() => setCurrentIndex(currentIndex + 1)}
                    >
                      {t("next")}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>

        <aside className="lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Question Palette</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const ans = answers[q.questionId];
                  const answered = Boolean(ans?.selectedAnswer);
                  const marked = Boolean(ans?.isMarkedForReview);
                  const active = idx === currentIndex;
                  return (
                    <button
                      key={q.questionId}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      className={`min-h-11 rounded-lg border text-xs font-bold ${
                        active
                          ? "border-blue-700 ring-2 ring-blue-300"
                          : "border-slate-200"
                      } ${
                        marked
                          ? "bg-amber-100 text-amber-900"
                          : answered
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-white text-slate-700"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </aside>
      </main>
    </div>
  );
}
