"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { z } from "zod";
import { otpRequestSchema, otpVerifySchema } from "@/lib/validators";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/browser";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LocaleSwitcher } from "@/components/layouts/LocaleSwitcher";

type OtpReqInput = z.infer<typeof otpRequestSchema>;
type OtpVerInput = z.infer<typeof otpVerifySchema>;

export default function OtpLoginPage() {
  const t = useTranslations("auth");
  const router = useRouter();
  const [roleChoice, setRoleChoice] = useState<"student" | "parent">(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search).get("role");
      if (p === "parent") return "parent";
    }
    return "student";
  });
  const [step, setStep] = useState<"phone" | "verify">("phone");
  const [phone, setPhone] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const phoneForm = useForm<OtpReqInput>({
    resolver: zodResolver(otpRequestSchema),
  });

  const verifyForm = useForm<OtpVerInput>({
    resolver: zodResolver(otpVerifySchema),
  });

  async function onRequestOtp(values: OtpReqInput) {
    setErrorMsg(null);
    if (!isSupabaseConfigured()) {
      setErrorMsg(
        "Supabase Phone Auth is not configured yet in .env.local.",
      );
      return;
    }

    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.signInWithOtp({
      phone: values.phone,
    });
    if (error) {
      setErrorMsg(error.message);
      return;
    }

    setPhone(values.phone);
    verifyForm.setValue("phone", values.phone);
    setStep("verify");
  }

  async function onVerifyOtp(values: OtpVerInput) {
    setErrorMsg(null);
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.verifyOtp({
      phone: values.phone,
      token: values.token,
      type: "sms",
    });

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    // Resolve authoritative role from server before redirecting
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
      // Fallback to selected portal tab
    }

    router.push(roleChoice === "parent" ? "/parent" : "/student");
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
          <div className="mb-2 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setRoleChoice("student")}
              className={`min-h-10 rounded-md text-xs font-semibold transition-colors ${
                roleChoice === "student"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              1. Student Login
            </button>
            <button
              type="button"
              onClick={() => setRoleChoice("parent")}
              className={`min-h-10 rounded-md text-xs font-semibold transition-colors ${
                roleChoice === "parent"
                  ? "bg-white text-blue-700 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              2. Parent Login
            </button>
          </div>
          <CardTitle>
            {roleChoice === "parent" ? "Parent Portal Sign In" : t("otpTitle")}
          </CardTitle>
          <CardDescription>{t("otpSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          {step === "phone" ? (
            <form onSubmit={phoneForm.handleSubmit(onRequestOtp)} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("phone")}
                </label>
                <Input
                  type="tel"
                  placeholder="+919876543210"
                  {...phoneForm.register("phone")}
                />
                {phoneForm.formState.errors.phone ? (
                  <p className="mt-1 text-xs text-red-600">
                    {phoneForm.formState.errors.phone.message}
                  </p>
                ) : null}
              </div>

              {errorMsg ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {errorMsg}
                </div>
              ) : null}

              <Button
                type="submit"
                className="w-full"
                disabled={phoneForm.formState.isSubmitting}
              >
                {t("sendOtp")}
              </Button>

              <div className="pt-2 text-center text-xs text-slate-500">
                <Link href="/login/staff" className="hover:text-slate-800 hover:underline">
                  Institute Management / Teacher Login →
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={verifyForm.handleSubmit(onVerifyOtp)} className="space-y-4">
              <p className="text-xs text-slate-600">OTP sent to {phone}</p>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t("otpCode")}
                </label>
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  {...verifyForm.register("token")}
                />
                {verifyForm.formState.errors.token ? (
                  <p className="mt-1 text-xs text-red-600">
                    {verifyForm.formState.errors.token.message}
                  </p>
                ) : null}
              </div>

              {errorMsg ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {errorMsg}
                </div>
              ) : null}

              <Button
                type="submit"
                className="w-full"
                disabled={verifyForm.formState.isSubmitting}
              >
                {t("verifyOtp")}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
