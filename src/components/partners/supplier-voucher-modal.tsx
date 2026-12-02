"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Routes } from "@/lib/routes";
import { RowPreviewModal } from "@/components/data-table";
import { CancelFinancialVoucherButton } from "@/components/partners/cancel-financial-voucher-button";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

type Receipt = {
  id: string;
  code: string;
  amount: number;
  method: string;
  reference: string | null;
  note: string | null;
  status: string;
  createdAt: string;
  cancelledAt: string | null;
  cancellationReason: string | null;
};
type Entry = {
  id: string;
  code: string;
  purchaseOrderId: string | null;
  amount: number;
  reason: string | null;
  reference: string | null;
  note: string | null;
  status?: string;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  createdAt: string;
};
type Preview = {
  supplier: { id: string; code: string; name: string };
  purchases: Array<{ id: string; code: string }>;
  payables: { receipts: Receipt[]; entries: Entry[] } | null;
};

type Voucher =
  | { kind: "payment"; supplier: Preview["supplier"]; receipt: Receipt }
  | { kind: "adjustment"; supplier: Preview["supplier"]; entry: Entry; purchaseCode: string | null };

type State = { status: "loading" } | { status: "error" } | { status: "ready"; voucher: Voucher };

/** Supplier payment (PCN) or debt adjustment (DCN) voucher, shown as a modal over the suppliers list. */
export function SupplierVoucherModal({
  supplierId,
  voucherId,
  onClose,
  onChanged,
}: {
  supplierId: string | null;
  voucherId: string | null;
  onClose: () => void;
  onChanged?: () => void;
}) {
  const t = useTranslations();
  const open = Boolean(supplierId && voucherId);
  const [state, setState] = useState<{ key: string; value: State } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const key = `${supplierId}:${voucherId}:${reloadKey}`;
  const reload = useCallback(() => {
    setReloadKey((value) => value + 1);
    onChanged?.();
  }, [onChanged]);

  useEffect(() => {
    if (!supplierId || !voucherId) return;
    const controller = new AbortController();
    fetch(`/api/suppliers/${encodeURIComponent(supplierId)}/preview`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload.ok) throw new Error("load");
        const data = payload.data as Preview;
        const receipt = data.payables?.receipts.find((row) => row.id === voucherId);
        if (receipt) return setState({ key, value: { status: "ready", voucher: { kind: "payment", supplier: data.supplier, receipt } } });
        const entry = data.payables?.entries.find((row) => row.id === voucherId);
        if (entry) {
          const purchaseCode = data.purchases.find((row) => row.id === entry.purchaseOrderId)?.code ?? null;
          return setState({ key, value: { status: "ready", voucher: { kind: "adjustment", supplier: data.supplier, entry, purchaseCode } } });
        }
        setState({ key, value: { status: "error" } });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          console.error(error);
          setState({ key, value: { status: "error" } });
        }
      });
    return () => controller.abort();
  }, [supplierId, voucherId, key]);

  const current: State = state?.key === key ? state.value : { status: "loading" };
  const voucher = current.status === "ready" ? current.voucher : null;
  const code = voucher ? (voucher.kind === "payment" ? voucher.receipt.code : voucher.entry.code) : "";
  const cancelled = voucher ? (voucher.kind === "payment" ? voucher.receipt.status : voucher.entry.status) === "cancelled" : false;

  return (
    <RowPreviewModal
      open={open}
      onClose={onClose}
      size="md"
      overlayClassName="z-[100]"
      title={code}
      subtitle={voucher && (
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>{t(voucher.kind === "payment" ? "suppliers.voucher.paymentTitle" : "suppliers.voucher.adjustmentTitle")}</span>
          <span>·</span>
          <span>{formatDate(voucher.kind === "payment" ? voucher.receipt.createdAt : voucher.entry.createdAt)}</span>
          <StatusBadge cancelled={cancelled} />
        </span>
      )}
      footer={voucher && !cancelled && (
        <div className="flex justify-end">
          {voucher.kind === "payment" ? (
            <CancelFinancialVoucherButton
              kind="supplier"
              receiptId={voucher.receipt.id}
              partyId={voucher.supplier.id}
              code={voucher.receipt.code}
              amount={voucher.receipt.amount}
              onCancelled={reload}
            />
          ) : (
            <CancelFinancialVoucherButton
              kind="supplierAdjustment"
              entryId={voucher.entry.id}
              partyId={voucher.supplier.id}
              code={voucher.entry.code}
              amount={Math.abs(voucher.entry.amount)}
              onCancelled={reload}
            />
          )}
        </div>
      )}
    >
      {current.status === "loading" && (
        <div className="flex min-h-40 items-center justify-center text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" aria-label={t("common.loading")} />
        </div>
      )}
      {current.status === "error" && (
        <div className="rounded-card border border-dashed border-border px-4 py-10 text-center text-sm font-medium text-slate-500">
          {t("suppliers.voucher.notFound")}
        </div>
      )}
      {voucher && <VoucherFields voucher={voucher} />}
    </RowPreviewModal>
  );
}

function VoucherFields({ voucher }: { voucher: Voucher }) {
  const t = useTranslations();
  const supplierLink = (
    <a href={Routes.supplierDetail(voucher.supplier.id)} className="font-semibold text-primary-600 hover:underline">
      {voucher.supplier.name}
    </a>
  );

  if (voucher.kind === "payment") {
    const { receipt } = voucher;
    return (
      <dl className="divide-y divide-border-soft">
        <Field label={t("suppliers.voucher.supplier")}>{supplierLink}</Field>
        <Field label={t("suppliers.voucher.amount")}>
          <span className="font-semibold tabular-nums text-ok">−{formatCurrency(receipt.amount)}</span>
        </Field>
        <Field label={t("suppliers.voucher.method")}>
          {receipt.method === "cash" ? t("cashbook.fundCash") : t("cashbook.fundBank")}
        </Field>
        <Field label={t("suppliers.voucher.reference")}>{receipt.reference || "—"}</Field>
        <Field label={t("suppliers.voucher.note")}>{receipt.note || "—"}</Field>
        {receipt.status === "cancelled" && (
          <>
            <Field label={t("suppliers.voucher.cancelledAt")}>{receipt.cancelledAt ? formatDate(receipt.cancelledAt) : "—"}</Field>
            <Field label={t("financialVoucherCancellation.reasonLabel")}>{receipt.cancellationReason || "—"}</Field>
          </>
        )}
      </dl>
    );
  }

  const { entry, purchaseCode } = voucher;
  return (
    <dl className="divide-y divide-border-soft">
      <Field label={t("suppliers.voucher.supplier")}>{supplierLink}</Field>
      <Field label={t("suppliers.voucher.adjustment")}>
        <span className={cn("font-semibold tabular-nums", entry.amount < 0 ? "text-ok" : "text-warn")}>
          {entry.amount > 0 ? "+" : "−"}{formatCurrency(Math.abs(entry.amount))}
        </span>
      </Field>
      <Field label={t("suppliers.voucher.reason")}>{entry.reason || "—"}</Field>
      <Field label={t("suppliers.voucher.purchase")}>
        {entry.purchaseOrderId ? (
          <a href={Routes.purchaseDetail(entry.purchaseOrderId)} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-600 hover:underline">
            {purchaseCode ?? entry.purchaseOrderId}
          </a>
        ) : "—"}
      </Field>
      <Field label={t("suppliers.voucher.reference")}>{entry.reference || "—"}</Field>
      <Field label={t("suppliers.voucher.note")}>{entry.note || "—"}</Field>
      {entry.status === "cancelled" && (
        <>
          <Field label={t("suppliers.voucher.cancelledAt")}>{entry.cancelledAt ? formatDate(entry.cancelledAt) : "—"}</Field>
          <Field label={t("financialVoucherCancellation.reasonLabel")}>{entry.cancellationReason || "—"}</Field>
        </>
      )}
    </dl>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

function StatusBadge({ cancelled }: { cancelled: boolean }) {
  const t = useTranslations();
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", cancelled ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok")}>
      {t(cancelled ? "financialVoucherCancellation.cancelled" : "financialVoucherCancellation.confirmed")}
    </span>
  );
}
