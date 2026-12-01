"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { staffLoginSchema } from "@/lib/validators";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/browser";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LocaleSwitcher } from "@/components/layouts/LocaleSwitcher";

type StaffLoginInput = z.infer<typeof staffLoginSchema>;

export default function StaffLoginPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<StaffLoginInput>({
    resolver: zodResolver(staffLoginSchema),
  });

  async function onSubmit(values: StaffLoginInput) {
    setServerError(null);
    if (!isSupabaseConfigured()) {
      setServerError(
        "Supabase keys are not configured yet in .env.local. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to sign in.",
      );
      return;
    }

    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      setServerError(error.message);
      return;
    }

    try {
      const meRes = await fetch("/api/v1/auth/me");
      if (meRes.ok) {
        const meJson = (await meRes.json()) as {
          success: boolean;
          data?: { redirectPath?: string };
        };
        if (meJson.success && meJson.data?.redirectPath) {
          router.push(meJson.data.redirectPath);
          router.refresh();
          return;
        }
      }
    } catch {
      // Fallback below
    }

    router.push("/admin");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-3 py-8">
      <div className="mb-4 flex w-full max-w-md items-center justify-between">
        <Link href="/" className="text-sm font-semibold text-blue-700 hover:underline">
          ← Institute Home
        </Link>
        <LocaleSwitcher />
      </div>

      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>{t("staffTitle")}</CardTitle>
          <CardDescription>{t("staffSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                {t("email")}
              </label>
              <Input
                type="email"
                autoComplete="email"
                placeholder="director@institute.in"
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
              <Input
                type="password"
                autoComplete="current-password"
                {...register("password")}
              />
              {errors.password ? (
                <p className="mt-1 text-xs text-red-600">
                  {errors.password.message}
                </p>
              ) : null}
            </div>

            {serverError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {serverError}
              </div>
            ) : null}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "..." : t("signIn")}
            </Button>

            <div className="flex flex-wrap justify-between gap-2 pt-2 text-xs text-slate-600">
              <Link href="/login/otp?role=student" className="font-medium text-blue-700 hover:underline">
                Student Login →
              </Link>
              <Link href="/login/otp?role=parent" className="font-medium text-slate-700 hover:underline">
                Parent Login →
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
