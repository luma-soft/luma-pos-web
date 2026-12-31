"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { TriangleAlert } from "lucide-react";
import { mobileDocumentTimestamp } from "@/app/(app)/sales/tabs/mobile-document-day";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { PartnerDebtDialog } from "@/components/partners/partner-debt-dialog";
import { useProductCatalog } from "@/components/product-catalog-provider";
import { Button } from "@/components/ui/button";
import { getQueuedPayments, onQueuedPaymentsChange, queuedPaymentTime, removeQueuedPayment, type QueuedPayment } from "@/lib/offline/payment-queue";
import { getOutbox, onQueuedOrdersChange, removeOutbox, type OutboxOrder } from "@/lib/offline/pos-store";
import { queuedSaleTime, queuedSaleTotal, reopenQueuedSaleHref, type QueuedSalePayload } from "@/lib/offline/queued-sale";
import { useQueueErrorText } from "@/lib/offline/use-queue-error-text";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency } from "@/lib/utils";

type Failed = { orders: OutboxOrder[]; payments: QueuedPayment[] };

/** What the server refused, kept current while this tab sends or drops entries. */
function useFailedEntries(scopeId: string): Failed {
  const [failed, setFailed] = useState<Failed>({ orders: [], payments: [] });
  useEffect(() => {
    let alive = true;
    const load = () => {
      void Promise.all([getOutbox(scopeId), getQueuedPayments(scopeId)]).then(([orders, payments]) => {
        if (alive) setFailed({ orders: orders.filter((item) => item.failed), payments: payments.filter((item) => item.failed) });
      });
    };
    load();
    const stops = [onQueuedOrdersChange(load), onQueuedPaymentsChange(load)];
    return () => { alive = false; for (const stop of stops) stop(); };
  }, [scopeId]);
  return failed;
}

/**
 * Sales and payments taken offline that the server refused (price changed,
 * invoice paid meanwhile…). They are not in the books, so every signed-in
 * screen says so until someone has dealt with them.
 */
export function OfflineSyncIssues({ scopeId }: { scopeId: string }) {
  const t = useTranslations("offline.issues");
  const failed = useFailedEntries(scopeId);
  const [open, setOpen] = useState(false);
  const onPos = usePathname() === Routes.POS;
  const count = failed.orders.length + failed.payments.length;
  if (count === 0) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "fixed inset-x-0 z-[60] mx-auto flex min-h-11 w-fit max-w-[calc(100%-24px)] items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-left text-sm font-medium text-amber-900 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:border-amber-900/60 dark:bg-amber-950 dark:text-amber-100 lg:bottom-auto lg:top-3 print:hidden",
          // Phones: above the tab bar, and in POS above its checkout bar too.
          onPos ? "bottom-[calc(var(--mobile-tabbar-space)+5.5rem)]" : "bottom-[calc(var(--mobile-tabbar-space)+0.5rem)]",
        )}
      >
        <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
        {t("notice", { count })}
      </button>
      {open && <IssuesDialog failed={failed} scopeId={scopeId} onClose={() => setOpen(false)} />}
    </>
  );
}

function IssuesDialog({ failed, scopeId, onClose }: { failed: Failed; scopeId: string; onClose: () => void }) {
  const t = useTranslations();
  const locale = useLocale();
  const { confirm } = useConfirmDialog();
  const errorText = useQueueErrorText();
  const { products } = useProductCatalog();
  const names = useMemo(() => new Map(products.map((product) => [product.id, productDisplayName(product)])), [products]);

  async function discard(remove: () => Promise<void>) {
    // The confirmation opens on a lower layer than this dialog.
    onClose();
    const confirmed = await confirm({
      title: t("offline.issues.discardTitle"),
      description: t("offline.issues.discardBody"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (confirmed) await remove();
  }

  return (
    <PartnerDebtDialog title={t("offline.issues.title")} onClose={onClose}>
      <p className="text-sm text-slate-500">{t("offline.issues.intro")}</p>
      <ul className="mt-3 divide-y divide-border">
        {failed.orders.map((item) => {
          const payload = (item.payload ?? {}) as QueuedSalePayload;
          return (
            <IssueRow
              key={item.storageId}
              title={t("offline.issues.sale")}
              time={mobileDocumentTimestamp(queuedSaleTime(payload, item.savedAt).toISOString(), locale)}
              detail={(payload.items ?? []).map((line) => `${names.get(line.productId) ?? line.productName ?? t("offline.issues.unknownProduct")} × ${line.quantity}`).join(", ")}
              amount={queuedSaleTotal(payload)}
              error={errorText(item.failReason)}
              href={reopenQueuedSaleHref(payload)}
              action={t("offline.issues.reopenSale")}
              onDiscard={() => discard(() => removeOutbox(scopeId, item.localId))}
            />
          );
        })}
        {failed.payments.map((item) => (
          <IssueRow
            key={item.storageId}
            title={item.kind === "customer" ? t("offline.debtReceipt") : t("offline.issues.payment", { code: item.orderCode })}
            time={mobileDocumentTimestamp(queuedPaymentTime(item).toISOString(), locale)}
            detail={item.customerName ?? ""}
            amount={item.payload.amount}
            error={errorText(item.errorKey)}
            href={item.kind === "customer" ? Routes.customerDetail(item.customerId) : Routes.order(item.orderId)}
            action={item.kind === "customer" ? t("offline.issues.openCustomer") : t("offline.issues.openOrder")}
            onDiscard={() => discard(() => removeQueuedPayment(item.storageId))}
          />
        ))}
      </ul>
    </PartnerDebtDialog>
  );
}

function IssueRow({ title, time, detail, amount, error, href, action, onDiscard }: {
  title: string;
  time: string;
  detail: string;
  amount: number;
  error: string;
  href: string | null;
  action: string;
  onDiscard: () => void;
}) {
  const t = useTranslations();
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{title}</span>
        <span className="shrink-0 font-semibold tabular-nums">{formatCurrency(amount)}</span>
      </div>
      <p className="mt-0.5 text-sm text-slate-500">{time}{detail ? ` · ${detail}` : ""}</p>
      <p className="mt-1 text-sm text-er">{error}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {/* A full load: POS only builds a cart from the link when it starts. */}
        {href && <Button type="button" variant="secondary" onClick={() => window.location.assign(href)}>{action}</Button>}
        <Button type="button" variant="ghost" onClick={onDiscard}>{t("common.delete")}</Button>
      </div>
    </li>
  );
}
