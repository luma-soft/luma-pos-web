"use client";

import { useImperativeHandle, useMemo, useState, useTransition, type Ref } from "react";
import { Pencil, WalletCards } from "lucide-react";
import { settleAction } from "@/lib/settle-action";
import { createSupplierPayableEntry, paySupplierPayable } from "@/lib/actions/payables";
import { MoneyInput } from "@/components/ui/money-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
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
export type SupplierPayableOverview = {
  currentDebt: number;
  invoices: Invoice[];
  bankAccounts: Array<{
    id: string;
    bankCode: string;
    accountNumber: string;
    accountName: string;
    isDefault: boolean;
  }>;
};

const UNALLOCATED_NOTE = "Khoản thanh toán chỉ trừ vào tổng công nợ, không ghi thanh toán cho phiếu nhập nào.";

const requestId = (prefix: string) => `${prefix}:${crypto.randomUUID()}`;

function localDateTimeValue(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export type SupplierPayableActionsHandle = { open: (mode: "pay" | "adjust") => void };

export function SupplierPayableActions({
  supplierId,
  overview,
  onChanged,
  hideTriggers = false,
  handleRef,
}: {
  supplierId: string;
  overview: SupplierPayableOverview;
  onChanged: () => void | Promise<void>;
  /** Phones open the dialogs from the profile's "…" menu instead. */
  hideTriggers?: boolean;
  handleRef?: Ref<SupplierPayableActionsHandle>;
}) {
  const [mode, setMode] = useState<"pay" | "adjust" | null>(null);
  useImperativeHandle(handleRef, () => ({ open: setMode }), []);
  return (
    <>
      {!hideTriggers && <>
      <button type="button" onClick={() => setMode("pay")} className="inline-flex h-10 min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-primary-600 bg-primary-600 px-3 text-sm font-semibold text-white hover:bg-primary-700 disabled:pointer-events-none disabled:opacity-50 lg:min-h-0 lg:min-w-0">
        <WalletCards className="h-4 w-4" />Thanh toán
      </button>
      <button type="button" onClick={() => setMode("adjust")} className="inline-flex h-10 min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm font-semibold text-slate-700 hover:bg-surface-2 dark:text-slate-200 lg:min-h-0 lg:min-w-0">
        <Pencil className="h-4 w-4" />Điều chỉnh
      </button>
      </>}
      {mode === "pay" && (
        <SupplierPaymentDialog
          supplierId={supplierId}
          overview={overview}
          onClose={() => setMode(null)}
          onChanged={onChanged}
        />
      )}
      {mode === "adjust" && (
        <SupplierAdjustmentDialog
          supplierId={supplierId}
          currentDebt={overview.currentDebt}
          onClose={() => setMode(null)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}

function SupplierPaymentDialog({
  supplierId,
  overview,
  onClose,
  onChanged,
}: {
  supplierId: string;
  overview: SupplierPayableOverview;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
}) {
  const phone = usePhoneLayout();
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<"cash" | "bank_transfer">("cash");
  const [occurredAt, setOccurredAt] = useState(() => localDateTimeValue(new Date()));
  const [bankAccountId, setBankAccountId] = useState(() =>
    overview.bankAccounts.find((account) => account.isDefault)?.id ?? overview.bankAccounts[0]?.id ?? "",
  );
  const [allocations, setAllocations] = useState(() => overview.invoices.map((invoice) => ({ purchaseOrderId: invoice.id, amount: 0 })));
  const [allocateToPurchases, setAllocateToPurchases] = useState(true);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [clientRequestId] = useState(() => requestId("web-supplier-payable"));
  const allocationTotal = useMemo(
    () => allocations.reduce((sum, row) => sum + row.amount, 0),
    [allocations],
  );
  // Paying above the current debt is a prepayment (KiotViet): the supplier's
  // debt goes negative.
  const prepayment = Math.max(0, amount - Math.max(0, overview.currentDebt));
  const valid = amount > 0 &&
    Boolean(occurredAt) &&
    (method !== "bank_transfer" || Boolean(bankAccountId)) &&
    allocationTotal <= amount + 0.01;
  const amountIssue = allocationTotal > amount + 0.01
      ? "Tổng phân bổ không được vượt số tiền thanh toán."
      : "";

  function allocate(value: number) {
    const automatic = autoAllocatePayment(value, overview.invoices, "newest");
    setAllocations(automatic.map((row) => ({ purchaseOrderId: row.id, amount: row.amount })));
  }

  function setPaymentAmount(value: number) {
    setAmount(value);
    allocate(allocateToPurchases ? value : 0);
  }

  function toggleAllocation(next: boolean) {
    setAllocateToPurchases(next);
    allocate(next ? amount : 0);
  }

  function submit() {
    if (!valid || pending) return;
    setError("");
    startTransition(async () => {
      const result = await settleAction(paySupplierPayable({
        supplierId,
        amount,
        method,
        bankAccountId: method === "bank_transfer" ? bankAccountId : null,
        occurredAt: new Date(occurredAt).toISOString(),
        allocations: allocations.filter((row) => row.amount > 0),
        allocateToPurchases,
        clientRequestId,
      }));
      if (!result.ok) {
        setError("Không thể ghi nhận thanh toán. Vui lòng kiểm tra số tiền, phân bổ và quyền thao tác.");
        return;
      }
      onClose();
      void onChanged();
    });
  }

  if (phone) {
    return (
      <DebtSheet title="Thanh toán nhà cung cấp" confirmLabel="Xác nhận" confirmDisabled={!valid} pending={pending} onConfirm={submit} onClose={onClose}>
        {error && <div className="rounded-[14px] bg-surface p-3"><DebtSheetNote tone="error">{error}</DebtSheetNote></div>}
        <DebtSheetSection title="Ghi nhận thanh toán">
          <DebtSheetBalance value={overview.currentDebt} tone="warning" />
          <DebtSheetTime value={occurredAt} onChange={setOccurredAt} />
          <DebtSheetAmount label="Số tiền thanh toán" value={amount} max={overview.currentDebt} onChange={(value) => setPaymentAmount(value ?? 0)} helper={`Số tiền tối đa ${formatCurrency(overview.currentDebt)}`} />
          <DebtSheetMethod value={method} onChange={setMethod} />
          {method === "bank_transfer" && (overview.bankAccounts.length > 0
            ? <Select aria-label="Số tài khoản" value={bankAccountId} onValueChange={setBankAccountId} options={overview.bankAccounts.map((account) => ({ value: account.id, label: `${account.bankCode} · ${account.accountNumber}`, description: account.accountName }))} rootClassName="w-full" />
            : <DebtSheetNote>Chưa có tài khoản đang hoạt động. Hãy thêm tài khoản trong Cài đặt trước khi ghi nhận chuyển khoản.</DebtSheetNote>)}
        </DebtSheetSection>
        <DebtSheetSection title="Phân bổ phiếu nhập">
          {overview.invoices.length === 0 && <DebtSheetNote>Không có phiếu nhập còn nợ; khoản thanh toán mới sẽ chưa phân bổ.</DebtSheetNote>}
          {overview.invoices.length > 0 && (
            <div className="flex min-h-11 items-center justify-between gap-3 text-[17px]">
              <span>Phân bổ vào phiếu nhập</span>
              <Toggle checked={allocateToPurchases} onChange={toggleAllocation} disabled={pending} aria-label="Phân bổ vào phiếu nhập" />
            </div>
          )}
          {overview.invoices.length > 0 && !allocateToPurchases && <DebtSheetNote>{UNALLOCATED_NOTE}</DebtSheetNote>}
          {allocateToPurchases && overview.invoices.map((invoice, index) => (
            <DebtSheetAllocationRow key={invoice.id} code={invoice.code} remaining={invoice.remaining} value={allocations[index]?.amount ?? 0} disabled={pending} onChange={(value) => setAllocations((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, amount: value } : row))} />
          ))}
          {allocateToPurchases && <>
            <DebtSheetRow label="Đã phân bổ" value={allocationTotal} />
            <DebtSheetRow label="Chưa phân bổ" value={Math.max(0, amount - allocationTotal)} />
          </>}
          {allocationTotal > amount + 0.01 && <DebtSheetNote tone="error">Tổng phân bổ không được vượt số tiền thanh toán.</DebtSheetNote>}
        </DebtSheetSection>
      </DebtSheet>
    );
  }

  return (
    <PartnerDebtDialog
      title="Thanh toán nhà cung cấp"
      onClose={onClose}
      footer={<>
        {allocateToPurchases && <p className={cn("text-xs", amountIssue ? "text-er" : "text-slate-500")}>Tổng phân bổ: {formatCurrency(allocationTotal)}{amount > allocationTotal ? ` · Chưa phân bổ: ${formatCurrency(amount - allocationTotal)}` : ""}{prepayment > 0.01 && !amountIssue ? ` · Trả trước NCC: ${formatCurrency(prepayment)}` : ""}{amountIssue ? ` — ${amountIssue}` : ""}</p>}
        {error && <p className="text-sm text-er">{error}</p>}
        <DebtDialogFooter onCancel={onClose} onConfirm={submit} confirmLabel={pending ? "Đang ghi nhận..." : "Xác nhận thanh toán"} disabled={!valid || pending} />
      </>}
    >
      <div className="flex min-h-0 flex-col gap-4 [&>*]:shrink-0">
        <DebtBalanceSummary value={overview.currentDebt} tone="warning" />
        <label className="block text-sm font-medium">
          Thời gian
          <Input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required className="mt-1 w-full" />
        </label>
        <label className="block text-sm font-medium">
          Số tiền thanh toán
          <MoneyInput value={amount} min={0} max={overview.currentDebt} onChange={(value) => setPaymentAmount(value ?? 0)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-right" />
          <span className="mt-1 block text-xs text-slate-500">Tối đa {formatCurrency(overview.currentDebt)}</span>
        </label>
        <div>
          <div className="mb-1.5 text-sm font-medium">Phương thức thanh toán</div>
          <div className="grid grid-cols-2">
            {(["cash", "bank_transfer"] as const).map((value) => (
              <button key={value} type="button" onClick={() => setMethod(value)} className={cn("min-h-11 border px-3 py-2 text-sm first:rounded-l-lg last:rounded-r-lg", method === value ? "border-primary-600 bg-primary-600 text-white" : "border-border", "min-w-11 lg:min-w-0")}>
                {value === "cash" ? "Tiền mặt" : "Chuyển khoản"}
              </button>
            ))}
          </div>
        </div>
        {method === "bank_transfer" && (
          <div className="space-y-1.5">
            <label htmlFor="supplier-payment-bank-account" className="block text-sm font-medium">Số tài khoản</label>
            {overview.bankAccounts.length > 0 ? (
              <Select
                id="supplier-payment-bank-account"
                aria-label="Số tài khoản"
                value={bankAccountId}
                onValueChange={setBankAccountId}
                options={overview.bankAccounts.map((account) => ({
                  value: account.id,
                  label: `${account.bankCode} · ${account.accountNumber}`,
                  description: account.accountName,
                }))}
                rootClassName="w-full"
              />
            ) : (
              <p className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-slate-500">
                Chưa có tài khoản đang hoạt động. Hãy thêm tài khoản trong Cài đặt trước khi ghi nhận chuyển khoản.
              </p>
            )}
          </div>
        )}
        <div className="flex min-h-0 flex-col !shrink">
          {overview.invoices.length === 0 ? <>
            <div className="mb-1.5 shrink-0 text-sm font-medium">Phân bổ phiếu nhập</div>
            <p className="rounded-lg border border-border p-4 text-sm text-slate-500">Không có phiếu nhập còn nợ; khoản thanh toán sẽ được ghi nhận chưa phân bổ.</p>
          </> : <>
            <label className="mb-1.5 flex w-fit shrink-0 cursor-pointer items-center gap-2 text-sm font-medium">
              <Checkbox checked={allocateToPurchases} disabled={pending} onChange={(event) => toggleAllocation(event.target.checked)} />
              Phân bổ vào phiếu nhập
            </label>
            {!allocateToPurchases ? <p className="text-xs text-slate-500">{UNALLOCATED_NOTE}</p> : (
              <div className="min-h-28 space-y-2 overflow-auto rounded-lg border border-border p-2">
                {overview.invoices.map((invoice, index) => (
                  <div key={invoice.id} className="flex items-center justify-between gap-3 text-sm">
                    <span>{invoice.code}<span className="ml-2 text-slate-400">còn {formatCurrency(invoice.remaining)}</span></span>
                    <MoneyInput
                      value={allocations[index]?.amount ?? 0}
                      min={0}
                      max={invoice.remaining}
                      disabled={pending}
                      onChange={(value) => setAllocations((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, amount: value ?? 0 } : row))}
                      className="w-32 rounded border border-border px-2 py-1 text-right"
                    />
                  </div>
                ))}
              </div>
            )}
          </>}
        </div>
      </div>
    </PartnerDebtDialog>
  );
}

function SupplierAdjustmentDialog({
  supplierId,
  currentDebt,
  onClose,
  onChanged,
}: {
  supplierId: string;
  currentDebt: number;
  onClose: () => void;
  onChanged: () => void | Promise<void>;
}) {
  const phone = usePhoneLayout();
  const [amount, setAmount] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [occurredAt, setOccurredAt] = useState(() => localDateTimeValue(new Date()));
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const [clientRequestId] = useState(() => requestId("web-supplier-payable-entry"));
  const valid = Boolean(occurredAt) && amount != null && amount !== currentDebt;

  function submit() {
    if (!valid || pending || amount == null || !occurredAt) return;
    const targetDebt = amount;
    setError("");
    startTransition(async () => {
      const result = await settleAction(createSupplierPayableEntry({
        supplierId,
        targetDebt,
        reason: reason.trim(),
        occurredAt: new Date(occurredAt).toISOString(),
        clientRequestId,
      }));
      if (!result.ok) {
        setError("Không thể điều chỉnh công nợ. Thao tác này yêu cầu quyền quản lý.");
        return;
      }
      onClose();
      void onChanged();
    });
  }

  if (phone) {
    return (
      <DebtSheet title="Điều chỉnh công nợ" confirmLabel="Xác nhận" confirmDisabled={!valid} pending={pending} onConfirm={submit} onClose={onClose}>
        {error && <div className="rounded-[14px] bg-surface p-3"><DebtSheetNote tone="error">{error}</DebtSheetNote></div>}
        <DebtSheetSection title="Điều chỉnh công nợ">
          <DebtSheetBalance value={currentDebt} tone="warning" />
          <DebtSheetTime value={occurredAt} onChange={setOccurredAt} />
          <DebtSheetAmount label="Dư nợ sau điều chỉnh" value={amount} min={-Number.MAX_SAFE_INTEGER} onChange={setAmount} helper="Nhập số âm nếu nhà cung cấp đang có số dư/trả trước." />
          <DebtSheetReason placeholder="Lý do điều chỉnh (không bắt buộc)" value={reason} onChange={setReason} showCount />
          <DebtSheetNote>Việc điều chỉnh sẽ ghi sổ công nợ của nhà cung cấp.</DebtSheetNote>
        </DebtSheetSection>
      </DebtSheet>
    );
  }

  return (
    <PartnerDebtDialog title="Điều chỉnh công nợ" onClose={onClose}>
      <div className="space-y-4">
        <DebtBalanceSummary value={currentDebt} tone="warning" />
        <label className="block text-sm font-medium">
          Thời gian
          <Input type="datetime-local" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} required className="mt-1 w-full" />
        </label>
        <label className="block text-sm font-medium">
          Công nợ mới
          <MoneyInput value={amount} min={-Number.MAX_SAFE_INTEGER} onChange={setAmount} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-right" />
          <span className="mt-1 block text-xs text-slate-500">Nhập số âm nếu nhà cung cấp đang có số dư/trả trước.</span>
        </label>
        <label className="block text-sm font-medium">
          Lý do (không bắt buộc)
          <textarea value={reason} maxLength={200} onChange={(event) => setReason(event.target.value)} className="mt-1 min-h-24 w-full rounded-lg border border-border p-2" />
          <span className="mt-1 block text-right text-xs text-slate-400">{reason.length}/200</span>
        </label>
        {error && <p className="text-sm text-er">{error}</p>}
        <DebtDialogFooter onCancel={onClose} onConfirm={submit} confirmLabel={pending ? "Đang lưu..." : "Xác nhận"} disabled={!valid || pending} />
      </div>
    </PartnerDebtDialog>
  );
}
