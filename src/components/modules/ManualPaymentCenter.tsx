"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Building2, CheckCircle2, Clock, Upload, XCircle } from "lucide-react";
import { manualPaymentSubmitSchema } from "@/lib/validators";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export interface InvoiceItem {
  id: string;
  invoice_number: string | null;
  title: string;
  net_amount_inr: number;
  paid_amount_inr: number;
  due_date: string;
  status: string;
}

export interface PaymentHistoryItem {
  id: string;
  invoice_id: string;
  amount_inr: number;
  payment_method: string;
  utr_reference: string | null;
  payment_date: string;
  status: string;
  rejection_reason: string | null;
  submitted_at: string;
}

export interface InstitutePaymentInfo {
  upi_id: string | null;
  account_holder_name: string;
  bank_account_number: string | null;
  ifsc_code: string | null;
  bank_name: string | null;
  payment_instructions: string;
  accepted_methods: string[];
  require_payment_proof: boolean;
}

type SubmitPaymentForm = z.input<typeof manualPaymentSubmitSchema>;

function buildManualIdempotencyKey(invoiceId: string, utr?: string): string {
  const suffix =
    utr && utr.trim().length > 0
      ? utr.trim()
      : globalThis.crypto.randomUUID();
  return `${invoiceId}-${suffix}`;
}

export function ManualPaymentCenter({
  supabaseReady,
  invoices,
  payments,
  paymentSettings,
}: {
  supabaseReady: boolean;
  invoices: InvoiceItem[];
  payments: PaymentHistoryItem[];
  paymentSettings: InstitutePaymentInfo | null;
}) {
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>(
    invoices[0]?.id ?? "",
  );
  const [proofPath, setProofPath] = useState<string>("");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [localPayments, setLocalPayments] =
    useState<PaymentHistoryItem[]>(payments);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<SubmitPaymentForm>({
    resolver: zodResolver(manualPaymentSubmitSchema),
    defaultValues: {
      invoiceId: invoices[0]?.id ?? "",
      paymentMethod: "upi",
      paymentDate: new Date().toISOString().slice(0, 10),
    },
  });

  async function handleProofFile(file: File) {
    if (!selectedInvoiceId) return;
    setUploadingProof(true);
    setFeedback(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
      const safeExt = ["png", "jpg", "jpeg", "webp", "pdf"].includes(ext)
        ? ext
        : "png";

      const urlRes = await fetch("/api/v1/payments/proof-upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoiceId: selectedInvoiceId,
          fileExt: safeExt,
        }),
      });
      const urlJson = (await urlRes.json()) as {
        success: boolean;
        data?: { storagePath: string; uploadUrl: string };
        error?: { message: string };
      };
      if (!urlRes.ok || !urlJson.success || !urlJson.data) {
        setFeedback({
          type: "error",
          text: urlJson.error?.message ?? "Failed to initiate proof upload",
        });
        return;
      }

      const uploadRes = await fetch(urlJson.data.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!uploadRes.ok) {
        setFeedback({
          type: "error",
          text: "Proof upload to private storage failed",
        });
        return;
      }
      setProofPath(urlJson.data.storagePath);
    } finally {
      setUploadingProof(false);
    }
  }

  async function onSubmit(values: SubmitPaymentForm) {
    setFeedback(null);
    if (!supabaseReady) {
      setFeedback({
        type: "error",
        text: "Supabase is not configured yet. Connect .env.local to submit real payment verification requests.",
      });
      return;
    }

    const res = await fetch("/api/v1/payments/manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...values,
        invoiceId: selectedInvoiceId || values.invoiceId,
        proofStoragePath: proofPath || undefined,
        idempotencyKey: buildManualIdempotencyKey(
          selectedInvoiceId,
          values.utrReference,
        ),
      }),
    });

    const json = (await res.json()) as {
      success: boolean;
      data?: { payment: PaymentHistoryItem };
      error?: { message: string };
    };

    if (!res.ok || !json.success || !json.data) {
      setFeedback({
        type: "error",
        text: json.error?.message ?? "Could not submit payment",
      });
      return;
    }

    setLocalPayments((prev) => [json.data!.payment, ...prev]);
    setProofPath("");
    reset();
    setFeedback({
      type: "success",
      text: "Payment submitted for institute verification (status: Pending Verification). Your balance will update once an administrator confirms receipt.",
    });
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-5 w-5 text-blue-700" />
              Institute Payment Details (Manual / UPI / Bank)
            </CardTitle>
            <CardDescription>
              Pay externally via your UPI or banking app, then submit the UTR reference below.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {paymentSettings ? (
              <>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <p>
                    <span className="font-medium text-slate-600">Account Holder:</span>{" "}
                    <span className="font-semibold">{paymentSettings.account_holder_name}</span>
                  </p>
                  {paymentSettings.upi_id ? (
                    <p>
                      <span className="font-medium text-slate-600">UPI ID:</span>{" "}
                      <code className="rounded bg-white px-2 py-0.5 font-semibold text-blue-700">
                        {paymentSettings.upi_id}
                      </code>
                    </p>
                  ) : null}
                  {paymentSettings.bank_name ? (
                    <p>
                      <span className="font-medium text-slate-600">Bank:</span>{" "}
                      {paymentSettings.bank_name} ({paymentSettings.ifsc_code})
                    </p>
                  ) : null}
                  {paymentSettings.bank_account_number ? (
                    <p>
                      <span className="font-medium text-slate-600">Account No:</span>{" "}
                      <code>{paymentSettings.bank_account_number}</code>
                    </p>
                  ) : null}
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  {paymentSettings.payment_instructions}
                </p>
              </>
            ) : (
              <p className="text-xs text-slate-500">
                {supabaseReady
                  ? "Institute has not configured UPI or bank details yet."
                  : "Connect Supabase in .env.local to load live institute UPI/bank instructions."}
              </p>
            )}

            <div className="space-y-2 pt-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Fee Invoices
              </p>
              {invoices.length === 0 ? (
                <p className="text-xs text-slate-500">No invoices assigned yet.</p>
              ) : (
                <div className="space-y-2">
                  {invoices.map((inv) => {
                    const balance = Math.max(
                      0,
                      Number(inv.net_amount_inr) - Number(inv.paid_amount_inr),
                    );
                    const active = selectedInvoiceId === inv.id;
                    return (
                      <button
                        key={inv.id}
                        type="button"
                        onClick={() => setSelectedInvoiceId(inv.id)}
                        className={`flex w-full items-center justify-between rounded-lg border p-3 text-left text-xs transition-colors ${
                          active
                            ? "border-blue-600 bg-blue-50"
                            : "border-slate-200 bg-white hover:bg-slate-50"
                        }`}
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {inv.title} {inv.invoice_number ? `(${inv.invoice_number})` : ""}
                          </p>
                          <p className="text-slate-500">Due: {inv.due_date}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-slate-900">
                            Due ₹{balance.toLocaleString("en-IN")}
                          </p>
                          <Badge variant={inv.status === "paid" ? "success" : "warning"}>
                            {inv.status}
                          </Badge>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="text-base">Submit Payment Reference</CardTitle>
            <CardDescription>
              All submissions enter <strong>pending_verification</strong> until confirmed by an institute administrator.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
              <input
                type="hidden"
                value={selectedInvoiceId}
                {...register("invoiceId")}
              />

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Amount Paid (INR)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="15000"
                    {...register("amountInr", { valueAsNumber: true })}
                  />
                  {errors.amountInr ? (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.amountInr.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Payment Method
                  </label>
                  <select
                    className="flex min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    {...register("paymentMethod")}
                  >
                    <option value="upi">UPI</option>
                    <option value="bank_transfer">NEFT / IMPS / Bank Transfer</option>
                    <option value="cash">Cash at Counter</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    UTR / Transaction Reference
                  </label>
                  <Input placeholder="432198765432" {...register("utrReference")} />
                  {errors.utrReference ? (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.utrReference.message}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Payment Date
                  </label>
                  <Input type="date" {...register("paymentDate")} />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Payment Screenshot / Receipt (Optional unless required)
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 text-xs text-slate-600 hover:bg-slate-100">
                  <Upload className="h-4 w-4" />
                  <span>
                    {uploadingProof
                      ? "Uploading to private storage..."
                      : proofPath
                        ? `Uploaded: ${proofPath.split("/").pop()}`
                        : "Choose PNG, JPG, WebP, or PDF"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleProofFile(f);
                    }}
                  />
                </label>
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

              <Button
                type="submit"
                className="w-full"
                disabled={isSubmitting || uploadingProof || !selectedInvoiceId}
              >
                {isSubmitting ? "Submitting..." : "Submit for Verification"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payment History</CardTitle>
        </CardHeader>
        <CardContent>
          {localPayments.length === 0 ? (
            <p className="text-sm text-slate-500">No payment submissions yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Amount</th>
                    <th className="py-2 pr-4">Method</th>
                    <th className="py-2 pr-4">UTR / Ref</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {localPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-4">{p.payment_date}</td>
                      <td className="py-2.5 pr-4 font-semibold">
                        ₹{Number(p.amount_inr).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2.5 pr-4 uppercase text-xs">{p.payment_method}</td>
                      <td className="py-2.5 pr-4 text-slate-600">
                        {p.utr_reference ?? "—"}
                      </td>
                      <td className="py-2.5">
                        {p.status === "received" || p.status === "captured" ? (
                          <Badge variant="success" className="gap-1">
                            <CheckCircle2 className="h-3 w-3" /> Received
                          </Badge>
                        ) : p.status === "rejected" ? (
                          <div className="space-y-0.5">
                            <Badge variant="danger" className="gap-1">
                              <XCircle className="h-3 w-3" /> Rejected
                            </Badge>
                            {p.rejection_reason ? (
                              <p className="text-xs text-red-600">
                                {p.rejection_reason}
                              </p>
                            ) : null}
                          </div>
                        ) : (
                          <Badge variant="warning" className="gap-1">
                            <Clock className="h-3 w-3" /> Pending Verification
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
