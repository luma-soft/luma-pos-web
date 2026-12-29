"use client";

import { useEffect, useEffectEvent, useImperativeHandle, useMemo, useState, useTransition, type Ref } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { CheckCircle2, MoreHorizontal, Pencil, QrCode, WalletCards } from "lucide-react";
import { settleAction } from "@/lib/settle-action";
import { collectCustomerReceivable, createCustomerReceivableEntry } from "@/lib/actions/receivables";
import { MoneyInput } from "@/components/ui/money-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { LumaActionMenu } from "@/components/ui/action-menu";
import {
  DebtBalanceSummary,
  DebtDialogFooter,
  PartnerDebtDialog,
} from "@/components/partners/partner-debt-dialog";
import { cn, formatCurrency } from "@/lib/utils";
import { autoAllocatePayment } from "@/lib/payments/auto-allocation";
import { usePhoneLayout } from "@/components/use-phone-layout";
import {
  DebtSheet,
  DebtSheetAllocationRow,
  DebtSheetAmount,
  DebtSheetBalance,
  DebtSheetMethod,
  DebtSheetNote,
  DebtSheetReason,
  DebtSheetRow,
  DebtSheetSection,
  DebtSheetTime,
} from "@/components/partners/partner-debt-sheet";

type Invoice = { id: string; code: string; createdAt: string; remaining: number };
/** The customer's open invoices and the store's bank accounts (GET /api/mobile/customers/:id/receivables). */
export type CustomerReceivableOverview = {
  currentDebt: number;
  invoices: Invoice[];
  bankAccounts: Array<{ id: string; bankCode: string; accountNumber: string; accountName: string; isDefault: boolean }>;
};
type Overview = CustomerReceivableOverview;
type Mode = "collect" | "adjust" | "discount" | "qr";
export type CustomerReceivableMode = Mode;
export type CustomerReceivableActionsHandle = { open: (mode: Mode) => void };

const UNALLOCATED_NOTE = "Khoản thu chỉ trừ vào tổng công nợ, không ghi thanh toán cho hóa đơn nào.";

const requestId = (prefix: string) => `${prefix}:${crypto.randomUUID()}`;
function localDateTimeValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CustomerReceivableActions({
  customerId,
  currentDebt,
  hideTriggers = false,
  handleRef,
}: {
  customerId: string;
  currentDebt: number;
  /** Phones open the dialogs from the detail screen's "…" menu instead of these buttons. */
  hideTriggers?: boolean;
  handleRef?: Ref<CustomerReceivableActionsHandle>;
}) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [qr, setQr] = useState<{ paymentId: string; imageUrl: string; reference: string; amount: number } | null>(null);
  const phone = usePhoneLayout();
  const router = useRouter();
  const qrPaid = useDebtQrPaid(qr?.paymentId ?? null, () => router.refresh());

  async function open(next: Mode) {
    setMode(next);
    setError("");
    if (next !== "collect" && next !== "qr") return;
    setLoading(true);
    try {
      const response = await fetch(`/api/mobile/customers/${encodeURIComponent(customerId)}/receivables`, { cache: "no-store" });
      const json = await response.json();
      if (!response.ok || !json.ok) throw new Error();
      setOverview(json.data as Overview);
    } catch {
      setError("Không tải được các hóa đơn còn nợ.");
    } finally {
      setLoading(false);
    }
  }

  useImperativeHandle(handleRef, () => ({ open: (next: Mode) => void open(next) }));

  async function createQr(invoice: Invoice, amount: number) {
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/payments/sepay", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: invoice.id, amount, reference: requestId("debt-qr").slice(0, 40) }),
      });
      const json = await response.json();
      if (!response.ok || !json.ok || !json.data?.qrImageUrl) throw new Error();
      setQr({ paymentId: json.data.paymentId, imageUrl: json.data.qrImageUrl, reference: json.data.reference, amount: json.data.amount }); setMode(null);
    } catch {
      setError("Không tạo được QR. Vui lòng kiểm tra số tiền.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {!hideTriggers && <>
      <button type="button" onClick={() => open("collect")} className="inline-flex h-10 min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-primary-600 bg-primary-600 px-3 text-sm font-semibold text-white hover:bg-primary-700 disabled:pointer-events-none disabled:opacity-50 lg:min-h-0 lg:min-w-0">
        <WalletCards className="h-4 w-4" />Thanh toán
      </button>
      <button type="button" onClick={() => open("adjust")} className="inline-flex h-10 min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-slate-700 hover:bg-surface-2 dark:text-slate-200 lg:min-h-0 lg:min-w-0">
        <Pencil className="h-4 w-4" />Điều chỉnh
      </button>
      <LumaActionMenu
        label="Thêm"
        icon={MoreHorizontal}
        side="top"
        className="inline-flex h-10 min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-slate-700 hover:bg-surface-2 dark:text-slate-200 lg:min-h-0 lg:min-w-0"
        items={[
          { key: "discount", label: "Chiết khấu thanh toán", icon: WalletCards, disabled: currentDebt <= 0, onSelect: () => open("discount") },
          { key: "qr", label: "Tạo QR", icon: QrCode, disabled: currentDebt <= 0 || loading, onSelect: () => open("qr") },
        ]}
      />
      </>}
      {mode === "collect" && loading && (phone
        ? <DebtSheet title="Thanh toán công nợ" confirmLabel="Xác nhận" confirmDisabled pending={false} onConfirm={() => undefined} onClose={() => setMode(null)}><DebtSheetNote>Đang tải hóa đơn...</DebtSheetNote></DebtSheet>
        : <PartnerDebtDialog title="Thanh toán công nợ" onClose={() => setMode(null)}><p className="text-sm text-slate-500">Đang tải hóa đơn...</p></PartnerDebtDialog>)}
      {mode === "collect" && !loading && <CustomerCollectDialog customerId={customerId} overview={overview} error={error} onError={setError} onClose={() => setMode(null)} />}
      {mode === "qr" && loading && <PartnerDebtDialog title="Tạo QR thanh toán" onClose={() => setMode(null)}><p className="text-sm text-slate-500">Đang tải hóa đơn...</p></PartnerDebtDialog>}
      {mode === "qr" && !loading && <QrCreateDialog invoices={overview?.invoices ?? []} error={error} onCreate={createQr} onClose={() => setMode(null)} />}
      {(mode === "adjust" || mode === "discount") && <EntryDialog customerId={customerId} currentDebt={currentDebt} mode={mode} error={error} onError={setError} onClose={() => setMode(null)} />}
      {qr && <PartnerDebtDialog title="QR thanh toán" onClose={() => setQr(null)}><div className="space-y-3 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- provider-returned VietQR URL is not a Next image asset. */}
        <img src={qr.imageUrl} alt="QR thanh toán" className="mx-auto h-64 w-64 rounded-lg border border-border" />
        <p className="text-sm">{formatCurrency(qr.amount)}</p><p className="text-xs text-slate-500">Mã tham chiếu: {qr.reference}</p>{qrPaid
          ? <p role="status" className="flex items-center justify-center gap-1.5 text-sm font-semibold text-ok"><CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />Đã nhận tiền, hóa đơn đã được ghi thanh toán.</p>
          : <p className="text-xs text-slate-500">Tiền vào tài khoản thì hóa đơn tự ghi thanh toán.</p>}
      </div></PartnerDebtDialog>}
    </>
  );
}

const DEBT_QR_POLL_MS = 4000;

/** Whether the debt QR on screen was paid. The invoice is updated by the server either way. */
function useDebtQrPaid(paymentId: string | null, onPaid: () => void) {
  const [paidId, setPaidId] = useState<string | null>(null);
  const paid = paymentId !== null && paidId === paymentId;
  const notify = useEffectEvent(onPaid);
  useEffect(() => {
    if (!paymentId || paid) return;
    let active = true;
    const timer = window.setInterval(async () => {
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      try {
        const response = await fetch(`/api/payments/sepay/${encodeURIComponent(paymentId)}`, { cache: "no-store" });
        const result = await response.json() as { ok: boolean; data?: { status?: string } };
        if (!active || !result.ok || !["confirmed", "reconciled", "manual_confirmed"].includes(result.data?.status ?? "")) return;
        setPaidId(paymentId);
        notify();
      } catch {
        // Checked again on the next tick.
      }
    }, DEBT_QR_POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [paid, paymentId]);
  return paid;
}

function QrCreateDialog({ invoices, error, onCreate, onClose }: { invoices: Invoice[]; error: string; onCreate: (invoice: Invoice, amount: number) => Promise<void>; onClose: () => void }) {
  const [invoiceId, setInvoiceId] = useState(() => invoices[0]?.id ?? "");
  const invoice = invoices.find((row) => row.id === invoiceId) ?? invoices[0];
  const [amount, setAmount] = useState(() => invoice?.remaining ?? 0);
  const [pending, startTransition] = useTransition();
  function submit() {
    if (!invoice || amount <= 0 || amount > invoice.remaining || pending) return;
    startTransition(() => { void onCreate(invoice, amount); });
  }
  return <PartnerDebtDialog title="Tạo QR thanh toán" onClose={onClose}>
    {!invoice ? <p className="text-sm text-er">Không có hóa đơn còn nợ.</p> : <div className="space-y-4">
      <label className="block text-sm font-medium">Hóa đơn<Select value={invoice.id} onValueChange={(value) => { const next = invoices.find((row) => row.id === value); setInvoiceId(value); setAmount(next?.remaining ?? 0); }} options={invoices.map((row) => ({ value: row.id, label: `${row.code} · còn ${formatCurrency(row.remaining)}` }))} searchable searchPlaceholder="Tìm mã hóa đơn" rootClassName="mt-1 w-full" menuMinWidth={440} /></label>
      <label className="block text-sm font-medium">Số tiền QR<MoneyInput value={amount} min={0} max={invoice.remaining} onChange={(value) => setAmount(value ?? 0)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-right" /></label>
      <p className="text-xs text-slate-500">Có thể thu một phần, tối đa {formatCurrency(invoice.remaining)} cho hóa đơn này.</p>
      {error && <p className="text-sm text-er">{error}</p>}<button type="button" disabled={amount <= 0 || amount > invoice.remaining || pending} onClick={submit} className="w-full rounded-lg bg-primary-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50 min-h-11 lg:min-h-0">{pending ? "Đang tạo QR..." : "Tạo QR"}</button>
    </div>}
  </PartnerDebtDialog>;
}

/** "Thanh toán công nợ": one receipt for the customer, allocated to their open invoices. */
export function CustomerCollectDialog({ customerId, overview, error, onError, onClose, submitCollect }: {
  customerId: string;
  overview: Overview | null;
  error: string;
  onError: (value: string) => void;
  onClose: () => void;
  /** Replaces the server call, e.g. the offline shell queues the receipt on the device. */
  submitCollect?: (input: Parameters<typeof collectCustomerReceivable>[0]) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const t = useTranslations();
  const router = useRouter();
  const phone = usePhoneLayout();
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<"cash" | "bank_transfer">("cash");
  const [occurredAt, setOccurredAt] = useState(() => localDateTimeValue(new Date()));
  const [bankAccountId, setBankAccountId] = useState(() => overview?.bankAccounts.find((account) => account.isDefault)?.id ?? overview?.bankAccounts[0]?.id ?? "");
  const [allocations, setAllocations] = useState<Array<{ orderId: string; amount: number }>>(() => (overview?.invoices ?? []).map((invoice) => ({ orderId: invoice.id, amount: 0 })));
  const [allocateToInvoices, setAllocateToInvoices] = useState(true);
  const [pending, startTransition] = useTransition();
  const [clientRequestId] = useState(() => requestId("web-receivable"));
  const allocationTotal = useMemo(() => allocations.reduce((sum, row) => sum + row.amount, 0), [allocations]);
  const overAllocated = allocationTotal > amount + 0.01;
  const valid = Boolean(overview && amount > 0 && occurredAt && allocationTotal <= amount + 0.01 && (method !== "bank_transfer" || bankAccountId));
  function allocate(value: number) {
    const automatic = autoAllocatePayment(value, overview?.invoices ?? []);
    setAllocations(automatic.map((row) => ({ orderId: row.id, amount: row.amount })));
  }
  function setPaymentAmount(value: number) {
    setAmount(value);
    allocate(allocateToInvoices ? value : 0);
  }
  function toggleAllocation(next: boolean) {
    setAllocateToInvoices(next);
    allocate(next ? amount : 0);
  }
  function submit() {
    if (!valid || pending) return;
    startTransition(async () => {
      const result = await settleAction((submitCollect ?? collectCustomerReceivable)({ customerId, amount, method, bankAccountId: method === "bank_transfer" ? bankAccountId : null, occurredAt: new Date(occurredAt).toISOString(), allocations: allocations.filter((row) => row.amount > 0), allocateToInvoices, clientRequestId }));
      if (!result.ok) return onError(t.has(result.error) ? t(result.error as never) : "Không thể ghi nhận phiếu thu.");
      onClose();
      // The backend action does not revalidate; reload the ledger and balance.
      if (!submitCollect) router.refresh();
    });
  }
  if (phone) {
    const prepayment = Math.max(0, amount - allocationTotal);
    return <DebtSheet title="Thanh toán công nợ" confirmLabel="Xác nhận" confirmDisabled={!valid} pending={pending} onConfirm={submit} onClose={onClose}>
      {!overview ? <DebtSheetNote tone="error">{error || "Không có dữ liệu công nợ."}</DebtSheetNote> : <>
        <DebtSheetSection title="Thanh toán công nợ">
          <DebtSheetBalance value={overview.currentDebt} />
          <DebtSheetTime value={occurredAt} onChange={setOccurredAt} />
          <DebtSheetAmount label="Số tiền thanh toán" value={amount} onChange={(value) => setPaymentAmount(value ?? 0)} helper="Có thể thanh toán vượt dư nợ để ghi nhận khách trả trước." />
          <DebtSheetMethod value={method} onChange={setMethod} />
          {method === "bank_transfer" && (overview.bankAccounts.length > 0
            ? <Select aria-label="Số tài khoản" value={bankAccountId} onValueChange={setBankAccountId} options={overview.bankAccounts.map((account) => ({ value: account.id, label: `${account.bankCode} · ${account.accountNumber}`, description: account.accountName }))} rootClassName="w-full" />
            : <DebtSheetNote>Chưa có tài khoản đang hoạt động. Hãy thêm tài khoản trong Cài đặt trước khi ghi nhận chuyển khoản.</DebtSheetNote>)}
          {error && <DebtSheetNote tone="error">{error}</DebtSheetNote>}
        </DebtSheetSection>
        <DebtSheetSection title="Phân bổ hóa đơn">
          {overview.invoices.length === 0 && <DebtSheetNote>Không có hóa đơn còn nợ; khoản thu sẽ được ghi nhận là tiền khách trả trước.</DebtSheetNote>}
          {overview.invoices.length > 0 && (
            <div className="flex min-h-11 items-center justify-between gap-3 text-[17px]">
              <span>Phân bổ vào hóa đơn</span>
              <Toggle checked={allocateToInvoices} onChange={toggleAllocation} disabled={pending} aria-label="Phân bổ vào hóa đơn" />
            </div>
          )}
          {overview.invoices.length > 0 && !allocateToInvoices && <DebtSheetNote>{UNALLOCATED_NOTE}</DebtSheetNote>}
          {allocateToInvoices && overview.invoices.map((invoice, index) => (
            <DebtSheetAllocationRow key={invoice.id} code={invoice.code} remaining={invoice.remaining} value={allocations[index]?.amount ?? 0} disabled={pending} onChange={(value) => setAllocations((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, amount: value } : row))} />
          ))}
          {allocateToInvoices && <>
            <DebtSheetRow label="Tổng đã phân bổ" value={allocationTotal} />
            <DebtSheetRow label="Khách trả trước" value={prepayment} />
          </>}
          {allocationTotal > amount + 0.01 && <DebtSheetNote tone="error">Số tiền phân bổ phải nằm trong dư nợ từng hóa đơn và không vượt số tiền thu.</DebtSheetNote>}
        </DebtSheetSection>
      </>}
    </DebtSheet>;
  }
  return <PartnerDebtDialog title="Thanh toán công nợ" onClose={onClose} footer={overview ? <>
    {allocateToInvoices && <p className={cn("text-xs", overAllocated ? "text-er" : "text-slate-500")}>Tổng phân bổ: {formatCurrency(allocationTotal)}{amount > allocationTotal ? ` · Khách trả trước: ${formatCurrency(amount - allocationTotal)}` : ""}{overAllocated ? " — không được vượt số tiền thanh toán." : ""}</p>}
    {error && <p className="text-sm text-er">{error}</p>}
    <DebtDialogFooter onCancel={onClose} onConfirm={submit} confirmLabel={pending ? "Đang ghi nhận..." : "Xác nhận thanh toán"} disabled={!valid || pending} />
  </> : undefined}>
    {!overview ? <p className="text-sm text-er">{error || "Không có dữ liệu công nợ."}</p> : <div className="flex min-h-0 flex-col gap-4 [&>*]:shrink-0">
      <DebtBalanceSummary value={overview.currentDebt} />
      <label className="block text-sm font-medium">Thời gian<Input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required className="mt-1 w-full" /></label>
      <label className="block text-sm font-medium">Số tiền thanh toán<MoneyInput value={amount} min={0} onChange={(value) => setPaymentAmount(value ?? 0)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-right" /><span className="mt-1 block text-xs text-slate-500">Có thể thanh toán vượt dư nợ để ghi nhận khách trả trước.</span></label>
      <div><div className="mb-1.5 text-sm font-medium">Phương thức thanh toán</div><div className="grid grid-cols-2">{(["cash", "bank_transfer"] as const).map((value) => <button key={value} type="button" onClick={() => setMethod(value)} className={cn("min-h-11 border px-3 py-2 text-sm first:rounded-l-lg last:rounded-r-lg", method === value ? "border-primary-600 bg-primary-600 text-white" : "border-border", "min-w-11 lg:min-w-0")}>{value === "cash" ? "Tiền mặt" : "Chuyển khoản"}</button>)}</div></div>
      {method === "bank_transfer" && <div className="space-y-1.5"><label htmlFor="customer-payment-bank-account" className="block text-sm font-medium">Số tài khoản</label>{overview.bankAccounts.length > 0 ? <Select id="customer-payment-bank-account" aria-label="Số tài khoản" value={bankAccountId} onValueChange={setBankAccountId} options={overview.bankAccounts.map((account) => ({ value: account.id, label: `${account.bankCode} · ${account.accountNumber}`, description: account.accountName }))} rootClassName="w-full" /> : <p className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-slate-500">Chưa có tài khoản đang hoạt động. Hãy thêm tài khoản trong Cài đặt trước khi ghi nhận chuyển khoản.</p>}</div>}
      <div className="flex min-h-0 flex-col !shrink">
        {overview.invoices.length === 0 ? <>
          <div className="mb-1.5 shrink-0 text-sm font-medium">Phân bổ hóa đơn</div>
          <p className="rounded-lg border border-border p-4 text-sm text-slate-500">Không có hóa đơn còn nợ; khoản thu sẽ được ghi nhận chưa phân bổ.</p>
        </> : <>
          <label className="mb-1.5 flex w-fit shrink-0 cursor-pointer items-center gap-2 text-sm font-medium">
            <Checkbox checked={allocateToInvoices} disabled={pending} onChange={(event) => toggleAllocation(event.target.checked)} />
            Phân bổ vào hóa đơn
          </label>
          {!allocateToInvoices ? <p className="text-xs text-slate-500">{UNALLOCATED_NOTE}</p> : <>
            <p aria-hidden={amount > 0} className={cn("mb-1.5 shrink-0 text-xs text-slate-500", amount > 0 && "invisible")}>Nhập tổng tiền thanh toán trước để bật phân bổ hóa đơn.</p>
            <div className="min-h-28 space-y-2 overflow-auto rounded-lg border border-border p-2">
              {overview.invoices.map((invoice, index) => <div key={invoice.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{invoice.code}<span className="ml-2 text-slate-400">còn {formatCurrency(invoice.remaining)}</span></span>
                <MoneyInput value={allocations[index]?.amount ?? 0} min={0} max={invoice.remaining} disabled={amount <= 0 || pending} onChange={(value) => setAllocations((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, amount: value ?? 0 } : row))} className="w-32 rounded border border-border px-2 py-1 text-right disabled:cursor-not-allowed disabled:opacity-50" />
              </div>)}
            </div>
          </>}
        </>}
      </div>
    </div>}
  </PartnerDebtDialog>;
}

function EntryDialog({ customerId, currentDebt, mode, error, onError, onClose }: { customerId: string; currentDebt: number; mode: "adjust" | "discount"; error: string; onError: (value: string) => void; onClose: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const phone = usePhoneLayout();
  const [amount, setAmount] = useState<number | null>(null); const [reason, setReason] = useState(""); const [pending, startTransition] = useTransition();
  const [occurredAt, setOccurredAt] = useState(() => localDateTimeValue(new Date()));
  const [clientRequestId] = useState(() => requestId("web-receivable-entry"));
  const signedAmount = mode === "discount" ? -Math.abs(amount ?? 0) : amount ?? 0;
  const type = mode === "discount" ? "settlement_discount" : signedAmount > 0 ? "adjustment_debit" : "adjustment_credit";
  const reasonRequired = mode === "discount";
  const reasonMissing = reasonRequired && !reason.trim();
  const valid = Boolean(occurredAt) && amount != null && !(mode === "adjust" ? amount === currentDebt : signedAmount === 0) && !reasonMissing && !pending;
  function submit() { if (!valid || amount == null || !occurredAt) return; startTransition(async () => { const result = await settleAction(createCustomerReceivableEntry({ customerId, ...(mode === "adjust" ? { targetDebt: amount } : { amount: signedAmount }), type, reason: reason.trim(), occurredAt: new Date(occurredAt).toISOString(), clientRequestId })); if (!result.ok) return onError(t.has(result.error) ? t(result.error as never) : "Không thể tạo chứng từ."); onClose(); router.refresh(); }); }
  if (phone) {
    const title = mode === "discount" ? "Chiết khấu thanh toán" : "Điều chỉnh công nợ";
    return <DebtSheet title={title} confirmLabel={mode === "discount" ? "Xác nhận" : "Lưu"} confirmDisabled={!valid} pending={pending} onConfirm={submit} onClose={onClose}>
      <DebtSheetSection title={title}>
        <DebtSheetBalance value={currentDebt} />
        <DebtSheetTime value={occurredAt} onChange={setOccurredAt} />
        <DebtSheetAmount label={mode === "adjust" ? "Công nợ mới" : "Số tiền"} value={amount} min={mode === "adjust" ? -Number.MAX_SAFE_INTEGER : 0} onChange={setAmount} helper={mode === "adjust" ? "Nhập số âm nếu khách hàng đang có số dư/trả trước." : undefined} />
        <DebtSheetReason placeholder={reasonRequired ? "Lý do" : "Lý do (không bắt buộc)"} value={reason} onChange={setReason} />
        {error && <DebtSheetNote tone="error">{error}</DebtSheetNote>}
        <DebtSheetNote>Điều chỉnh sẽ ghi một giao dịch vào sổ công nợ và cần quyền quản lý.</DebtSheetNote>
      </DebtSheetSection>
    </DebtSheet>;
  }
  return <PartnerDebtDialog title={mode === "discount" ? "Chiết khấu thanh toán" : "Điều chỉnh công nợ"} onClose={onClose}><div className="space-y-4"><DebtBalanceSummary value={currentDebt} /><label className="block text-sm font-medium">Thời gian<Input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required className="mt-1 w-full" /></label><label className="block text-sm font-medium">{mode === "adjust" ? "Công nợ mới" : "Số tiền"}<MoneyInput value={amount} min={mode === "adjust" ? -Number.MAX_SAFE_INTEGER : 0} onChange={setAmount} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-right" /></label>{mode === "adjust" && <p className="text-xs text-slate-500">Nhập số âm nếu khách hàng có số dư/trả trước.</p>}<label className="block text-sm font-medium">{reasonRequired ? "Lý do" : "Lý do (không bắt buộc)"}<textarea value={reason} maxLength={200} onChange={(event) => setReason(event.target.value)} className="mt-1 min-h-24 w-full rounded-lg border border-border p-2" /><span className="mt-1 block text-right text-xs text-slate-400">{reason.length}/200</span></label>{error && <p className="text-sm text-er">{error}</p>}<DebtDialogFooter onCancel={onClose} onConfirm={submit} confirmLabel={pending ? "Đang lưu..." : "Xác nhận"} disabled={!valid} /></div></PartnerDebtDialog>;
}
