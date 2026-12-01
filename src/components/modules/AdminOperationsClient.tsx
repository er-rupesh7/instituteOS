"use client";

import { useState } from "react";
import { Check, Eye, Globe, X } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import type { InstituteBrandingConfig } from "@/lib/branding/schema";

export interface AdminPendingPayment {
  id: string;
  invoice_id: string;
  amount_inr: number;
  payment_method: string;
  utr_reference: string | null;
  payment_date: string;
  proof_storage_path: string | null;
  status: string;
  students?: { full_name: string; admission_no: string | null } | null;
}

export interface AdminStudentItem {
  id: string;
  full_name: string;
  admission_no: string | null;
  phone: string;
  target_exam: string | null;
  status: string;
}

export function AdminOperationsClient({
  initialPayments,
  initialStudents,
  initialBranding,
  initialPaymentSettings,
}: {
  initialPayments: AdminPendingPayment[];
  initialStudents: AdminStudentItem[];
  initialBranding: InstituteBrandingConfig;
  initialPaymentSettings: {
    upi_id: string | null;
    account_holder_name: string;
    bank_account_number: string | null;
    ifsc_code: string | null;
    bank_name: string | null;
    payment_instructions: string;
    require_payment_proof: boolean;
  } | null;
}) {
  const [tab, setTab] = useState<"verify" | "settings" | "branding" | "students">(
    "verify",
  );
  const [payments, setPayments] = useState(initialPayments);
  const [students, setStudents] = useState(initialStudents);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null,
  );

  // Payment Settings form state
  const [upiId, setUpiId] = useState(initialPaymentSettings?.upi_id ?? "");
  const [holder, setHolder] = useState(
    initialPaymentSettings?.account_holder_name ?? initialBranding.instituteName,
  );
  const [bankName, setBankName] = useState(initialPaymentSettings?.bank_name ?? "");
  const [accountNo, setAccountNo] = useState(
    initialPaymentSettings?.bank_account_number ?? "",
  );
  const [ifsc, setIfsc] = useState(initialPaymentSettings?.ifsc_code ?? "");
  const [instructions, setInstructions] = useState(
    initialPaymentSettings?.payment_instructions ??
      "Pay via UPI or Bank Transfer and submit UTR below.",
  );
  const [requireProof, setRequireProof] = useState(
    initialPaymentSettings?.require_payment_proof ?? false,
  );

  // Branding state
  const [instName, setInstName] = useState(initialBranding.instituteName);
  const [shortName, setShortName] = useState(initialBranding.shortName);
  const [primaryColor, setPrimaryColor] = useState(initialBranding.primaryColor);
  const [loginTitle, setLoginTitle] = useState(initialBranding.login.title);
  const [receiptFooter, setReceiptFooter] = useState(
    initialBranding.receiptBranding.footerText,
  );

  // Student + Invoice state
  const [stuName, setStuName] = useState("");
  const [stuPhone, setStuPhone] = useState("");
  const [invStudentId, setInvStudentId] = useState(initialStudents[0]?.id ?? "");
  const [invTitle, setInvTitle] = useState("Annual Tuition Fee");
  const [invAmount, setInvAmount] = useState("25000");
  const [invDue, setInvDue] = useState("2027-01-15");

  async function verifyPayment(paymentId: string, decision: "approve" | "reject") {
    setNotice(null);
    setBusyAction(`verify:${paymentId}`);
    try {
      const res = await fetch(`/api/v1/payments/${paymentId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          reason: rejectReasons[paymentId] ?? "",
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message: string };
      };
      if (!res.ok || !json.success) {
        setNotice({
          type: "err",
          text: json.error?.message ?? "Verification failed",
        });
        return;
      }

      setPayments((prev) =>
        prev.map((p) =>
          p.id === paymentId
            ? { ...p, status: decision === "approve" ? "received" : "rejected" }
            : p,
        ),
      );
      setNotice({
        type: "ok",
        text: `Payment ${decision === "approve" ? "approved & marked received" : "rejected"}.`,
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function viewProof(path: string) {
    setBusyAction(`proof:${path}`);
    try {
      const res = await fetch(
        `/api/v1/payments/proof-upload-url?path=${encodeURIComponent(path)}`,
      );
      const json = (await res.json()) as {
        success: boolean;
        data?: { signedUrl: string };
        error?: { message: string };
      };
      if (res.ok && json.success && json.data?.signedUrl) {
        window.open(json.data.signedUrl, "_blank", "noopener,noreferrer");
      } else {
        setNotice({
          type: "err",
          text: json.error?.message ?? "Unable to load signed proof URL",
        });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function savePaymentSettings(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setBusyAction("settings");
    try {
      const res = await fetch("/api/v1/payments/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          upiId,
          accountHolderName: holder,
          bankName,
          bankAccountNumber: accountNo,
          ifscCode: ifsc,
          paymentInstructions: instructions,
          acceptedMethods: ["upi", "bank_transfer", "cash"],
          requirePaymentProof: requireProof,
          isActive: true,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message: string };
      };
      setNotice(
        res.ok && json.success
          ? { type: "ok", text: "Institute payment settings saved." }
          : { type: "err", text: json.error?.message ?? "Save failed" },
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function saveBranding(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setBusyAction("branding");
    try {
      const res = await fetch("/api/v1/branding", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instituteName: instName,
          shortName,
          primaryColor,
          login: { title: loginTitle, subtitle: initialBranding.login.subtitle },
          receiptBranding: { footerText: receiptFooter },
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message: string };
      };
      setNotice(
        res.ok && json.success
          ? { type: "ok", text: "Organization branding updated." }
          : { type: "err", text: json.error?.message ?? "Branding update failed" },
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function registerStudent(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setBusyAction("student");
    try {
      const res = await fetch("/api/v1/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName: stuName, phone: stuPhone }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { student: AdminStudentItem };
        error?: { message: string };
      };
      if (!res.ok || !json.success || !json.data) {
        setNotice({
          type: "err",
          text: json.error?.message ?? "Could not register student",
        });
        return;
      }
      setStudents((prev) => [json.data!.student, ...prev]);
      setInvStudentId(json.data.student.id);
      setStuName("");
      setStuPhone("");
      setNotice({ type: "ok", text: "Student admitted successfully." });
    } finally {
      setBusyAction(null);
    }
  }

  async function createInvoice(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setBusyAction("invoice");
    try {
      const res = await fetch("/api/v1/fees/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: invStudentId,
          title: invTitle,
          grossAmountInr: Number(invAmount),
          dueDate: invDue,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        error?: { message: string };
      };
      setNotice(
        res.ok && json.success
          ? { type: "ok", text: "Fee invoice created for student." }
          : { type: "err", text: json.error?.message ?? "Invoice creation failed" },
      );
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["verify", "Payment Verification"],
              ["settings", "UPI / Bank Settings"],
              ["branding", "White-Label Branding"],
              ["students", "Students & Invoices"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              variant={tab === key ? "default" : "outline"}
              onClick={() => setTab(key)}
            >
              {label}
            </Button>
          ))}
        </div>
        <Link
          href="/admin/website"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-semibold text-blue-800 hover:bg-blue-100"
        >
          <Globe className="h-3.5 w-3.5" />
          Open Website Builder
        </Link>
      </div>

      {notice ? (
        <div
          className={`rounded-lg border p-3 text-xs ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      ) : null}

      {tab === "verify" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Manual Payment Verification Queue</CardTitle>
            <CardDescription>
              Check bank/UPI statement before approving. Every decision writes an immutable audit log.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <p className="text-sm text-slate-500">No payments submitted yet.</p>
            ) : (
              <div className="space-y-3">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-semibold">
                        {p.students?.full_name ?? "Student"} — ₹
                        {Number(p.amount_inr).toLocaleString("en-IN")}
                      </p>
                      <p className="text-slate-600">
                        {p.payment_method.toUpperCase()} • UTR:{" "}
                        <strong>{p.utr_reference ?? "N/A"}</strong> • {p.payment_date}
                      </p>
                      <Badge
                        variant={
                          p.status === "received"
                            ? "success"
                            : p.status === "rejected"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {p.status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {p.proof_storage_path ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyAction === `proof:${p.proof_storage_path}`}
                          onClick={() => void viewProof(p.proof_storage_path!)}
                        >
                          <Eye className="h-3.5 w-3.5" />{" "}
                          {busyAction === `proof:${p.proof_storage_path}` ? "Opening..." : "Proof"}
                        </Button>
                      ) : null}
                      {p.status === "pending_verification" ? (
                        <>
                          <Input
                            placeholder="Rejection reason (optional)"
                            className="h-9 w-44 text-xs"
                            value={rejectReasons[p.id] ?? ""}
                            onChange={(e) =>
                              setRejectReasons((prev) => ({
                                ...prev,
                                [p.id]: e.target.value,
                              }))
                            }
                          />
                          <Button
                            size="sm"
                            disabled={busyAction === `verify:${p.id}`}
                            onClick={() => void verifyPayment(p.id, "approve")}
                          >
                            <Check className="h-3.5 w-3.5" />{" "}
                            {busyAction === `verify:${p.id}` ? "Saving..." : "Approve"}
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={busyAction === `verify:${p.id}`}
                            onClick={() => void verifyPayment(p.id, "reject")}
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {tab === "settings" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Institute Payment Configuration</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={savePaymentSettings} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Account Holder Name</label>
                <Input value={holder} onChange={(e) => setHolder(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">UPI ID</label>
                <Input value={upiId} onChange={(e) => setUpiId(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Bank Name</label>
                <Input value={bankName} onChange={(e) => setBankName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Account Number</label>
                <Input value={accountNo} onChange={(e) => setAccountNo(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">IFSC Code</label>
                <Input value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} />
              </div>
              <div className="flex items-center gap-2 pt-5">
                <input
                  id="reqProof"
                  type="checkbox"
                  checked={requireProof}
                  onChange={(e) => setRequireProof(e.target.checked)}
                />
                <label htmlFor="reqProof" className="text-xs font-medium">
                  Require payment screenshot/receipt
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Payment Instructions</label>
                <Input value={instructions} onChange={(e) => setInstructions(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={busyAction === "settings"}>
                  {busyAction === "settings" ? "Saving..." : "Save Payment Settings"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {tab === "branding" ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Organization White-Label Branding</CardTitle>
            <CardDescription>
              Overrides deployment defaults (`config/institute.config.json`) strictly for your institute.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveBranding} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Institute Name</label>
                <Input value={instName} onChange={(e) => setInstName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Short Name</label>
                <Input value={shortName} onChange={(e) => setShortName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Primary Color (Hex)</label>
                <Input value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Login Heading</label>
                <Input value={loginTitle} onChange={(e) => setLoginTitle(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium">Receipt Footer Text</label>
                <Input value={receiptFooter} onChange={(e) => setReceiptFooter(e.target.value)} />
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={busyAction === "branding"}>
                  {busyAction === "branding" ? "Saving..." : "Save Branding"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {tab === "students" ? (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Register / Admit Student</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={registerStudent} className="space-y-3">
                  <Input
                    placeholder="Student Full Name"
                    value={stuName}
                    onChange={(e) => setStuName(e.target.value)}
                  />
                  <Input
                    placeholder="+919876543210"
                    value={stuPhone}
                    onChange={(e) => setStuPhone(e.target.value)}
                  />
                  <Button type="submit" disabled={busyAction === "student"}>
                    {busyAction === "student" ? "Admitting..." : "Admit Student"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Create Fee Invoice</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={createInvoice} className="space-y-3">
                  <select
                    className="flex min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    value={invStudentId}
                    onChange={(e) => setInvStudentId(e.target.value)}
                  >
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.admission_no ?? s.phone})
                      </option>
                    ))}
                  </select>
                  <Input value={invTitle} onChange={(e) => setInvTitle(e.target.value)} />
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      type="number"
                      value={invAmount}
                      onChange={(e) => setInvAmount(e.target.value)}
                    />
                    <Input
                      type="date"
                      value={invDue}
                      onChange={(e) => setInvDue(e.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={!invStudentId || busyAction === "invoice"}>
                    {busyAction === "invoice" ? "Creating..." : "Create Invoice"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Admitted Students ({students.length})</CardTitle>
              <CardDescription>
                Live organization student roster synchronized with invoicing and portal access.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {students.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 p-4 text-sm text-slate-500">
                  No admitted students in this institute yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs text-slate-500">
                      <tr>
                        <th className="py-2 pr-4">Name</th>
                        <th className="py-2 pr-4">Admission No</th>
                        <th className="py-2 pr-4">Phone</th>
                        <th className="py-2 pr-4">Exam</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.map((stu) => (
                        <tr key={stu.id}>
                          <td className="py-2.5 pr-4 font-medium text-slate-900">{stu.full_name}</td>
                          <td className="py-2.5 pr-4 font-mono text-xs text-slate-600">
                            {stu.admission_no ?? "Pending"}
                          </td>
                          <td className="py-2.5 pr-4 text-slate-600">{stu.phone}</td>
                          <td className="py-2.5 pr-4 text-slate-600">{stu.target_exam ?? "—"}</td>
                          <td className="py-2.5">
                            <Badge variant={stu.status === "active" ? "success" : "default"}>
                              {stu.status}
                            </Badge>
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
      ) : null}
    </div>
  );
}
