"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { staffRegisterOrgSchema } from "@/lib/validators";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LocaleSwitcher } from "@/components/layouts/LocaleSwitcher";

type OnboardInput = z.input<typeof staffRegisterOrgSchema>;

export default function OnboardingPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<OnboardInput>({
    resolver: zodResolver(staffRegisterOrgSchema),
    defaultValues: { defaultLocale: "en" },
  });

  async function onSubmit(values: OnboardInput) {
    setFeedback(null);
    const res = await fetch("/api/v1/orgs/onboard", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });

    const json = (await res.json()) as {
      success: boolean;
      error?: { message: string };
    };

    if (!res.ok || !json.success) {
      setFeedback({
        type: "error",
        text: json.error?.message ?? "Failed to create workspace",
      });
      return;
    }

    setFeedback({
      type: "success",
      text: "Institute workspace created! Redirecting to staff sign in...",
    });
    setTimeout(() => router.push("/login/staff"), 1200);
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-3 py-8">
      <div className="mb-4 flex w-full max-w-lg items-center justify-between">
        <Link href="/" className="text-sm font-semibold text-blue-700 hover:underline">
          ← CoachHub
        </Link>
        <LocaleSwitcher />
      </div>

      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>{t("onboardTitle")}</CardTitle>
          <CardDescription>{t("onboardSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t("fullName")}
              </label>
              <Input placeholder="Dr. Rajesh Sharma" {...register("fullName")} />
              {errors.fullName ? (
                <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("orgName")}
                </label>
                <Input
                  placeholder="Apex Science Academy"
                  {...register("organizationName")}
                />
                {errors.organizationName ? (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.organizationName.message}
                  </p>
                ) : null}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("orgSlug")}
                </label>
                <Input placeholder="apex-science" {...register("organizationSlug")} />
                {errors.organizationSlug ? (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.organizationSlug.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t("email")}
              </label>
              <Input
                type="email"
                placeholder="owner@apexscience.in"
                {...register("email")}
              />
              {errors.email ? (
                <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t("password")}
              </label>
              <Input type="password" {...register("password")} />
              {errors.password ? (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              ) : null}
            </div>

            {feedback ? (
              <div
                className={`rounded-lg border p-3 text-xs ${
                  feedback.type === "error"
                    ? "border-red-200 bg-red-50 text-red-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                {feedback.text}
              </div>
            ) : null}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "..." : t("createWorkspace")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
