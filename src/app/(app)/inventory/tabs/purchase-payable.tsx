"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { supplierDebtDocumentHref } from "@/components/partners/supplier-debt-document-link";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

export type PurchasePayableDocument = {
  id: string;
  kind: "import_payment" | "payment" | "return" | "adjustment";
  code: string;
  createdAt: string;
  amount: number;
  status: string;
};

export type PurchasePayable = {
  purchaseId: string;
  total: number;
  paid: number;
  otherReductions: number;
  remaining: number;
  documents: PurchasePayableDocument[];
};

/** Debt of one purchase as the supplier ledger sees it (returns, adjustments, payments). */
export function usePurchasePayable(purchaseId: string, version: string) {
  const [state, setState] = useState<{ key: string; data: PurchasePayable | null } | null>(null);
  const key = `${purchaseId}:${version}`;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/purchases/${encodeURIComponent(purchaseId)}/payables`, { cache: "no-store", signal: controller.signal })
      .then((response) => response.json())
      .then((payload) => setState({ key, data: payload?.ok ? (payload.data as PurchasePayable) : null }))
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, data: null });
      });
    return () => controller.abort();
  }, [purchaseId, key]);

  return state?.key === key ? state.data : null;
}

function documentHref(document: PurchasePayableDocument, supplierId: string | null) {
  if (document.kind === "import_payment" || !supplierId) return null;
  return supplierDebtDocumentHref(
    {
      id: document.id,
      kind: document.kind,
      code: document.code,
      purchaseOrderId: null,
      receiptId: document.kind === "payment" ? document.id : null,
    },
    supplierId,
  );
}

/** Payments, returns and adjustments that changed this purchase's debt. */
export function PurchasePayableDocuments({
  documents,
  supplierId,
  className,
}: {
  documents: PurchasePayableDocument[];
  supplierId: string | null;
  className?: string;
}) {
  const t = useTranslations();
  if (documents.length === 0) return null;
  return (
    <div className={cn("space-y-2", className)}>
      <div className="font-semibold">{t("purchases.payable.history")}</div>
      <ul className="divide-y divide-border-soft">
        {documents.map((document) => {
          const href = documentHref(document, supplierId);
          const cancelled = document.status === "cancelled";
          return (
            <li key={document.id} className="flex items-start justify-between gap-3 py-2">
              <div className="min-w-0">
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary-600 hover:underline">
                    {document.code}
                  </a>
                ) : (
                  <span className="font-semibold">{document.code}</span>
                )}
                <div className="text-xs text-slate-500">
                  {t(`purchases.payable.kinds.${document.kind}` as never)} · {formatDate(document.createdAt)}
                  {cancelled && <span className="ml-1 text-warn">· {t("financialVoucherCancellation.cancelled")}</span>}
                </div>
              </div>
              <span className={cn(
                "shrink-0 font-semibold tabular-nums",
                cancelled ? "text-slate-400 line-through" : document.amount < 0 ? "text-ok" : "text-warn",
              )}>
                {document.amount > 0 ? "+" : "−"}{formatCurrency(Math.abs(document.amount))}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
