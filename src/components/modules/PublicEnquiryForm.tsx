"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { leadCreateSchema } from "@/lib/validators";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type EnquiryInput = z.input<typeof leadCreateSchema>;

export function PublicEnquiryForm({
  orgSlug,
  courseOptions = [],
}: {
  orgSlug: string;
  courseOptions?: string[];
}) {
  const [status, setStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EnquiryInput>({
    resolver: zodResolver(leadCreateSchema),
    defaultValues: {
      source: "website",
      interestedCourse: courseOptions[0] ?? "",
    },
  });

  async function onSubmit(values: EnquiryInput) {
    setStatus(null);
    const res = await fetch("/api/v1/crm/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...values, organizationSlug: orgSlug }),
    });
    const json = (await res.json()) as {
      success: boolean;
      data?: { lead?: { tracking_code?: string } };
      error?: { message: string };
    };

    if (!res.ok || !json.success) {
      setStatus({
        type: "error",
        message: json.error?.message ?? "Unable to submit enquiry",
      });
      return;
    }

    const ref = json.data?.lead?.tracking_code;
    reset();
    setStatus({
      type: "success",
      message: ref
        ? `Enquiry submitted! Reference ID: ${ref}. Our admission counsellor will contact you shortly.`
        : "Enquiry received! Our admission counsellor will contact you shortly.",
    });
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Student Full Name
          </label>
          <Input placeholder="Aarav Kulkarni" {...register("fullName")} />
          {errors.fullName ? (
            <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>
          ) : null}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Student / Primary Mobile
          </label>
          <Input placeholder="+919876543210" {...register("phone")} />
          {errors.phone ? (
            <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Parent / Guardian Name
          </label>
          <Input placeholder="Rajesh Kulkarni" {...register("guardianName")} />
          {errors.guardianName ? (
            <p className="mt-1 text-xs text-red-600">
              {errors.guardianName.message}
            </p>
          ) : null}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Guardian Mobile (Optional)
          </label>
          <Input placeholder="+919876543211" {...register("guardianPhone")} />
          {errors.guardianPhone ? (
            <p className="mt-1 text-xs text-red-600">
              {errors.guardianPhone.message}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Current Class
          </label>
          <Input placeholder="Class 11 / Dropper" {...register("currentClass")} />
          {errors.currentClass ? (
            <p className="mt-1 text-xs text-red-600">
              {errors.currentClass.message}
            </p>
          ) : null}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Target Examination
          </label>
          <Input placeholder="NEET UG / JEE Main" {...register("targetExam")} />
          {errors.targetExam ? (
            <p className="mt-1 text-xs text-red-600">{errors.targetExam.message}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Interested Course / Batch
          </label>
          {courseOptions.length > 0 ? (
            <select
              className="flex min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
              {...register("interestedCourse")}
            >
              {courseOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="General Counselling">General Counselling</option>
            </select>
          ) : (
            <Input
              placeholder="2-Year Integrated NEET / JEE"
              {...register("interestedCourse")}
            />
          )}
          {errors.interestedCourse ? (
            <p className="mt-1 text-xs text-red-600">
              {errors.interestedCourse.message}
            </p>
          ) : null}
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            How did you hear about us?
          </label>
          <select
            className="flex min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
            {...register("source")}
          >
            <option value="website">Institute Website</option>
            <option value="scholarship_test">Scholarship Announcement</option>
            <option value="parent_referral">Parent / Student Referral</option>
            <option value="campus_visit">Campus Visit</option>
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">
          Email (Optional)
        </label>
        <Input
          type="email"
          placeholder="student@example.com"
          {...register("email")}
        />
      </div>

      {status ? (
        <div
          className={`rounded-lg border p-3 text-xs ${
            status.type === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-emerald-200 bg-emerald-50 text-emerald-700"
          }`}
        >
          {status.message}
        </div>
      ) : null}

      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? "Submitting..." : "Submit Admission Enquiry"}
      </Button>
    </form>
  );
}
