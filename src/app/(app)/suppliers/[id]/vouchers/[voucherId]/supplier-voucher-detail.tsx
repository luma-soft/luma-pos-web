"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { Routes } from "@/lib/routes";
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

export function SupplierVoucherDetail({ supplierId, voucherId }: { supplierId: string; voucherId: string }) {
  const t = useTranslations();
  const [state, setState] = useState<State>({ status: "loading" });
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/suppliers/${encodeURIComponent(supplierId)}/preview`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || !payload.ok) throw new Error("load");
        const data = payload.data as Preview;
        const receipt = data.payables?.receipts.find((row) => row.id === voucherId);
        if (receipt) return setState({ status: "ready", voucher: { kind: "payment", supplier: data.supplier, receipt } });
        const entry = data.payables?.entries.find((row) => row.id === voucherId);
        if (entry) {
          const purchaseCode = data.purchases.find((row) => row.id === entry.purchaseOrderId)?.code ?? null;
          return setState({ status: "ready", voucher: { kind: "adjustment", supplier: data.supplier, entry, purchaseCode } });
        }
        setState({ status: "error" });
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          console.error(error);
          setState({ status: "error" });
        }
      });
    return () => controller.abort();
  }, [supplierId, voucherId, reloadKey]);

  if (state.status === "loading") {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" aria-label={t("common.loading")} />
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-2xl p-4 lg:p-8">
        <div className="rounded-card border border-dashed border-border px-4 py-10 text-center text-sm font-medium text-slate-500">
          {t("suppliers.voucher.notFound")}
        </div>
      </div>
    );
  }

  const { voucher } = state;
  const supplierLink = (
    <Link href={Routes.supplierDetail(voucher.supplier.id)} className="font-semibold text-primary-600 hover:underline">
      {voucher.supplier.name}
    </Link>
  );

  if (voucher.kind === "payment") {
    const { receipt } = voucher;
    const cancelled = receipt.status === "cancelled";
    return (
      <VoucherShell
        code={receipt.code}
        title={t("suppliers.voucher.paymentTitle")}
        createdAt={receipt.createdAt}
        badge={<StatusBadge cancelled={cancelled} />}
        action={!cancelled && (
          <CancelFinancialVoucherButton
            kind="supplier"
            receiptId={receipt.id}
            partyId={voucher.supplier.id}
            code={receipt.code}
            amount={receipt.amount}
            onCancelled={reload}
          />
        )}
      >
        <Field label={t("suppliers.voucher.supplier")}>{supplierLink}</Field>
        <Field label={t("suppliers.voucher.amount")}>
          <span className="font-semibold tabular-nums text-ok">−{formatCurrency(receipt.amount)}</span>
        </Field>
        <Field label={t("suppliers.voucher.method")}>
          {receipt.method === "cash" ? t("cashbook.fundCash") : t("cashbook.fundBank")}
        </Field>
        <Field label={t("suppliers.voucher.reference")}>{receipt.reference || "—"}</Field>
        <Field label={t("suppliers.voucher.note")}>{receipt.note || "—"}</Field>
        {cancelled && (
          <>
            <Field label={t("suppliers.voucher.cancelledAt")}>{receipt.cancelledAt ? formatDate(receipt.cancelledAt) : "—"}</Field>
            <Field label={t("financialVoucherCancellation.reasonLabel")}>{receipt.cancellationReason || "—"}</Field>
          </>
        )}
      </VoucherShell>
    );
  }

  const { entry, purchaseCode } = voucher;
  const entryCancelled = entry.status === "cancelled";
  return (
    <VoucherShell
      code={entry.code}
      title={t("suppliers.voucher.adjustmentTitle")}
      createdAt={entry.createdAt}
      badge={<StatusBadge cancelled={entryCancelled} />}
      action={!entryCancelled && (
        <CancelFinancialVoucherButton
          kind="supplierAdjustment"
          entryId={entry.id}
          partyId={voucher.supplier.id}
          code={entry.code}
          amount={Math.abs(entry.amount)}
          onCancelled={reload}
        />
      )}
    >
      <Field label={t("suppliers.voucher.supplier")}>{supplierLink}</Field>
      <Field label={t("suppliers.voucher.adjustment")}>
        <span className={cn("font-semibold tabular-nums", entry.amount < 0 ? "text-ok" : "text-warn")}>
          {entry.amount > 0 ? "+" : "−"}{formatCurrency(Math.abs(entry.amount))}
        </span>
      </Field>
      <Field label={t("suppliers.voucher.reason")}>{entry.reason || "—"}</Field>
      <Field label={t("suppliers.voucher.purchase")}>
        {entry.purchaseOrderId ? (
          <Link href={Routes.purchaseDetail(entry.purchaseOrderId)} className="font-semibold text-primary-600 hover:underline">
            {purchaseCode ?? entry.purchaseOrderId}
          </Link>
        ) : "—"}
      </Field>
      <Field label={t("suppliers.voucher.reference")}>{entry.reference || "—"}</Field>
      <Field label={t("suppliers.voucher.note")}>{entry.note || "—"}</Field>
      {entryCancelled && (
        <>
          <Field label={t("suppliers.voucher.cancelledAt")}>{entry.cancelledAt ? formatDate(entry.cancelledAt) : "—"}</Field>
          <Field label={t("financialVoucherCancellation.reasonLabel")}>{entry.cancellationReason || "—"}</Field>
        </>
      )}
    </VoucherShell>
  );
}

function VoucherShell({
  code,
  title,
  createdAt,
  badge,
  action,
  children,
}: {
  code: string;
  title: string;
  createdAt: string;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4 lg:p-8">
      <header className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm text-slate-500">{title}</div>
          <h1 className="text-xl font-semibold">{code}</h1>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <span>{formatDate(createdAt)}</span>
            {badge}
          </div>
        </div>
        {action}
      </header>
      <dl className="divide-y divide-border-soft rounded-card border border-border-soft bg-surface px-4">{children}</dl>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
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
