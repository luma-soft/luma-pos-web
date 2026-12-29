"use client";

import { isDeletedProductName } from "@/lib/products/deleted-product";
import { ProductRecordLink } from "@/components/product-record-link";
import { productLineDisplayName } from "@/lib/products/variant-presentation";

import { type ReactNode, useCallback } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Copy, FilePenLine, ReceiptText } from "lucide-react";
import { PurchaseCancelButton } from "../../purchases/purchase-cancel-button";
import { RowPreviewModal } from "@/components/data-table";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobilePurchaseDetail } from "./purchase-detail-mobile";
import { DocumentEditHistory } from "@/components/edit-history/document-edit-history";
import { PurchasePayableDocuments, usePurchasePayable } from "./purchase-payable";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import { DisabledEditTooltip } from "@/components/disabled-edit-tooltip";
import { PrintTemplateMenu } from "@/components/print/print-template-menu";
import { QuickEditDate, QuickEditNoteButton } from "@/components/document-quick-edit";
import { modalActionSizeClassName } from "@/components/ui/button-variants";
import { Routes } from "@/lib/routes";
import { updateModalUrlQuery } from "@/lib/modal-url-query";
import { useModalSearchParams } from "@/lib/use-modal-search-params";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import type { getPurchase, getPurchases } from "@/lib/data/inventory";
import type { PrintTemplate } from "@/lib/print/template-shared";

export type PurchaseRow = Awaited<ReturnType<typeof getPurchases>>["rows"][number] | NonNullable<Awaited<ReturnType<typeof getPurchase>>>;
type PurchaseItem = PurchaseRow["items"][number];

function purchaseItemDiscountDetails(item: PurchaseItem) {
  return {
    mode: "discountMode" in item ? item.discountMode : undefined,
    input: "discountInput" in item ? item.discountInput : null,
  };
}

function statusClass(status: string) {
  if (status === "cancelled") return "bg-er-soft text-er";
  if (status === "returned" || status === "draft") return "bg-warn-soft text-warn";
  return "bg-ok-soft text-ok";
}

/** Debt still owed on a purchase; prefers the supplier-ledger figure (returns, adjustments) from the backend. */
export function purchaseOwed(purchase: PurchaseRow) {
  if (purchase.status === "cancelled") return 0;
  if ("payableRemaining" in purchase && typeof purchase.payableRemaining === "number") return purchase.payableRemaining;
  return Math.max(0, Number(purchase.total) - Number(purchase.amountPaid));
}

/** Paid above the purchase total: kept as supplier credit (negative supplier debt). */
export function purchasePrepaid(purchase: PurchaseRow) {
  if (purchase.status === "cancelled") return 0;
  return Math.max(0, Number(purchase.amountPaid) - Number(purchase.total));
}

export function PurchaseDetailModal({
  purchase,
  printTemplates,
  onClose,
}: {
  purchase: PurchaseRow | null;
  printTemplates: Pick<PrintTemplate, "id" | "name" | "paperDefault">[];
  onClose?: () => void;
}) {
  if (onClose) {
    return (
      <PurchaseDetailModalContent
        purchase={purchase}
        printTemplates={printTemplates}
        onClose={onClose}
      />
    );
  }
  return (
    <RouteAwarePurchaseDetailModal
      purchase={purchase}
      printTemplates={printTemplates}
    />
  );
}

function RouteAwarePurchaseDetailModal({
  purchase,
  printTemplates,
}: {
  purchase: PurchaseRow | null;
  printTemplates: Pick<PrintTemplate, "id" | "name" | "paperDefault">[];
}) {
  const searchParams = useModalSearchParams();
  const close = useCallback(() => updateModalUrlQuery({ detailPurchaseId: null }), []);
  const visiblePurchase = searchParams.get("detailPurchaseId") === purchase?.id ? purchase : null;

  return (
    <PurchaseDetailModalContent
      purchase={visiblePurchase}
      printTemplates={printTemplates}
      onClose={close}
    />
  );
}

function PurchaseDetailModalContent({
  purchase,
  printTemplates,
  onClose,
}: {
  purchase: PurchaseRow | null;
  printTemplates: Pick<PrintTemplate, "id" | "name" | "paperDefault">[];
  onClose: () => void;
}) {
  const phone = usePhoneLayout();
  // Phones push PurchaseReceiptDetailView's grouped screen instead of the modal.
  if (phone) return purchase ? <MobilePurchaseDetail purchase={purchase} onBack={onClose} /> : null;
  return (
    <RowPreviewModal
      open={Boolean(purchase)}
      onClose={onClose}
      title={purchase?.code ?? ""}
      subtitle={purchase && (
        <span className="inline-flex items-center gap-2">
          <span>{formatDate(purchase.createdAt)}</span>
          <PurchaseStatusBadge status={purchase.status} />
        </span>
      )}
      bodyClassName="flex flex-col !overflow-hidden"
      // Opened from supplier history/payables, it must sit above the pushed phone screens.
      overlayClassName="z-[100]"
      footer={purchase && <PurchaseDetailFooter purchase={purchase} printTemplates={printTemplates} />}
    >
      {purchase && <PurchaseDetailContent purchase={purchase} />}
    </RowPreviewModal>
  );
}

export function PurchaseStatusBadge({ status }: { status: string }) {
  const t = useTranslations();
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", statusClass(status))}>
      {t(`purchases.status.${status}` as never)}
    </span>
  );
}

/** Changes whenever a saved edit could have added a history entry. */
export function purchaseHistoryVersion(purchase: Pick<PurchaseRow, "status" | "total" | "amountPaid" | "note">) {
  return [purchase.status, purchase.total, purchase.amountPaid, purchase.note].join("|");
}

function PurchaseDetailContent({ purchase }: { purchase: PurchaseRow }) {
  const t = useTranslations();
  const total = Number(purchase.total);
  const payable = usePurchasePayable(purchase.id, `${purchase.status}:${purchase.amountPaid}`);
  const paid = payable?.paid ?? Number(purchase.amountPaid);
  const otherReductions = payable?.otherReductions ?? 0;
  const owed = payable?.remaining ?? purchaseOwed(purchase);

  return (
    <div className="grid min-h-0 flex-1 grid-rows-[minmax(120px,1fr)_auto] gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:grid-rows-1">
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">{t("purchases.detail.items", { count: purchase.items.length })}</div>
            <div className="text-xs text-slate-400"><PartnerDetailLink kind="supplier" partnerId={purchase.supplierId} name={purchase.supplierName} /></div>
          </div>
          <ReceiptText className="h-5 w-5 text-slate-400" />
        </div>
        <div className="min-h-0 flex-1 divide-y divide-border-soft overflow-auto overscroll-contain rounded-lg border border-border lg:hidden" data-mobile-audit="inventory-purchase-items">
          {purchase.items.map((item) => {
            const discount = Number(item.discount);
            const discountDetails = purchaseItemDiscountDetails(item);
            return (
              <article key={item.id} className="space-y-2 p-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <ProductRecordLink
                    productId={item.productId}
                    deleted={isDeletedProductName(item.productName)}
                    unitName={item.unitName}
                    newTab
                    className="inline-flex min-h-11 min-w-11 flex-1 items-center break-words font-semibold"
                    linkClassName="text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                  >
                    {productLineDisplayName(item)}
                  </ProductRecordLink>
                  <div className="shrink-0 font-semibold tabular-nums">{formatCurrency(Number(item.total))}</div>
                </div>
                <div className="text-xs text-slate-500">{item.sku} · {formatNumber(Number(item.quantity))} {item.unitName || item.baseUnit}</div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <span>{t("purchases.cols.unitCost")}: <b className="tabular-nums">{formatCurrency(Number(item.unitCost))}</b></span>
                  <span className="text-right">{t("orders.cols.discount")}: <b className="tabular-nums">{discount > 0 ? <>{discountDetails.mode === "pct" && discountDetails.input != null && `${formatNumber(Number(discountDetails.input))}% · `}{formatCurrency(discount)}</> : "—"}</b></span>
                  <span>{t("orders.cols.unitPriceAfterDiscount")}: <b className="tabular-nums">{formatCurrency(Number(item.quantity) > 0 ? Number(item.total) / Number(item.quantity) : Number(item.unitCost))}</b></span>
                </div>
              </article>
            );
          })}
        </div>
        <div className="hidden min-h-0 flex-1 overflow-auto overscroll-contain rounded-lg border border-border lg:block">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-canvas text-left text-xs uppercase text-slate-500">
                <th className="px-3 py-2.5 font-semibold">{t("products.fields.sku")}</th>
                <th className="px-3 py-2.5 font-semibold">{t("orders.cols.product")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("purchases.cols.qty")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("purchases.cols.unitCost")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("orders.cols.discount")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("orders.cols.unitPriceAfterDiscount")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("orders.cols.lineTotal")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {purchase.items.map((item) => {
                const discount = Number(item.discount);
                const discountDetails = purchaseItemDiscountDetails(item);
                return (
                  <tr key={item.id}>
                    <td className="px-3 py-3">
                      <ProductRecordLink productId={item.productId} unitName={item.unitName} deleted={isDeletedProductName(item.productName)} newTab className="font-medium" linkClassName="text-primary-600 hover:underline">
                        {item.sku}
                      </ProductRecordLink>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium">{productLineDisplayName(item)}</div>
                      <div className="text-xs text-slate-400">{item.unitName || item.baseUnit}</div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatNumber(Number(item.quantity))}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(Number(item.unitCost))}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-500">
                      {discount > 0 ? <>{discountDetails.mode === "pct" && discountDetails.input != null && <div>{formatNumber(Number(discountDetails.input))}%</div>}{formatCurrency(discount)}</> : "—"}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(Number(item.quantity) > 0 ? Number(item.total) / Number(item.quantity) : Number(item.unitCost))}</td>
                    <td className="px-3 py-3 text-right tabular-nums font-semibold">{formatCurrency(Number(item.total))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {(purchase.note || purchase.status !== "cancelled") && (
          <div className="shrink-0 rounded-lg bg-canvas px-3 py-2.5 text-sm">
            <div className="mb-1 flex items-center justify-between gap-2">
              <div className="text-xs font-medium text-slate-500">{t("purchases.detail.note")}</div>
              {purchase.status !== "cancelled" && <QuickEditNoteButton kind="purchase" id={purchase.id} note={purchase.note} className="-my-1.5 -mr-1.5" />}
            </div>
            <p className={cn("whitespace-pre-wrap break-words", purchase.note ? "text-slate-700 dark:text-slate-200" : "text-slate-400")}>{purchase.note || t("documentQuickEdit.noNote")}</p>
          </div>
        )}
      </div>

      <div className="grid shrink-0 grid-cols-1 gap-3 text-sm sm:grid-cols-2 lg:block lg:space-y-3">
        <div className="space-y-2 rounded-lg border border-border-soft p-3">
          <div className="font-semibold">{t("purchases.detail.info")}</div>
          <InfoLine label={t("purchases.cols.supplier")}>
            <PartnerDetailLink kind="supplier" partnerId={purchase.supplierId} name={purchase.supplierName} className="text-right font-medium" />
          </InfoLine>
          {purchase.supplierPhone && <InfoLine label={t("customers.cols.phone")} value={purchase.supplierPhone} />}
          <InfoLine label={t("orders.cols.date")}>
            <QuickEditDate kind="purchase" id={purchase.id} value={purchase.createdAt} editable={purchase.status !== "cancelled"} className="-my-1.5" />
          </InfoLine>
          {purchase.createdByName && <InfoLine label={t("purchases.detail.receiver")} value={purchase.createdByName} />}
          {purchase.invoiceNumber && <InfoLine label={t("purchases.invoiceNumber")} value={purchase.invoiceNumber} />}
        </div>

        <div className="space-y-2 rounded-lg border border-border-soft p-3">
          <div className="font-semibold">{t("purchases.detail.payment")}</div>
          <InfoLine label={t("purchases.subtotal")} value={formatCurrency(Number(purchase.subtotal))} />
          {Number(purchase.discount) > 0 && (
            <InfoLine label={t("pos.discount")} value={`- ${formatCurrency(Number(purchase.discount))}`} valueClassName="text-ok" />
          )}
          {Number(purchase.tax) > 0 && (
            <InfoLine label={`VAT ${formatNumber(Number(purchase.vatRate))}%`} value={formatCurrency(Number(purchase.tax))} />
          )}
          <InfoLine label={t("orders.cols.total")} value={formatCurrency(total)} valueClassName="text-primary-600 text-base" strong />
          <InfoLine label={t("purchases.amountPaid")} value={formatCurrency(paid)} />
          {otherReductions !== 0 && (
            <InfoLine
              label={t("purchases.payable.otherReductions")}
              value={`${otherReductions > 0 ? "- " : "+ "}${formatCurrency(Math.abs(otherReductions))}`}
              valueClassName={otherReductions > 0 ? "text-ok" : "text-warn"}
            />
          )}
          <InfoLine
            label={t("purchases.cols.owed")}
            value={formatCurrency(owed)}
            valueClassName={owed > 0 ? "text-warn" : "text-ok"}
            strong
          />
          {purchasePrepaid(purchase) > 0 && (
            <InfoLine
              label={t("purchases.prepaid")}
              value={formatCurrency(purchasePrepaid(purchase))}
              valueClassName="text-ok"
            />
          )}
          {payable && (
            <PurchasePayableDocuments
              documents={payable.documents}
              supplierId={purchase.supplierId}
              className="border-t border-border-soft pt-2"
            />
          )}
          <DocumentEditHistory kind="purchase" id={purchase.id} version={purchaseHistoryVersion(purchase)} className="border-t border-border-soft pt-2" />
        </div>
      </div>
    </div>
  );
}

function PurchaseDetailFooter({ purchase, printTemplates }: { purchase: PurchaseRow; printTemplates: Pick<PrintTemplate, "id" | "name" | "paperDefault">[] }) {
  const t = useTranslations();
  const canChange = purchase.status === "received" || purchase.status === "draft";
  const blockedByReturn = purchase.hasReturns || purchase.status === "returned";
  const printHref = `${Routes.purchase(purchase.id)}/print`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {canChange && <PurchaseCancelButton purchaseId={purchase.id} compact />}
        {canChange && (
          <Link href={Routes.purchaseCopy(purchase.id)} target="_blank" rel="noreferrer" className={`inline-flex ${modalActionSizeClassName} min-w-11 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-semibold text-slate-600 hover:bg-surface-2 lg:min-w-0`}>
            <Copy className="h-3.5 w-3.5" />
            {t("purchases.copy")}
          </Link>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(purchase.status === "received" || purchase.status === "returned") && (
          purchase.hasRemainingReturnQuantity ? (
            <Link href={`${Routes.PurchaseReturns}/new?purchaseOrderId=${encodeURIComponent(purchase.id)}`} target="_blank" rel="noreferrer" className={`inline-flex ${modalActionSizeClassName} min-w-11 items-center gap-1.5 rounded-lg border border-primary-200 px-3 text-xs font-semibold text-primary-600 hover:bg-primary-50 lg:min-w-0`}>
              Trả hàng NCC
            </Link>
          ) : (
            <DisabledEditTooltip
              reason={t("purchaseReturns.fullyReturnedHint")}
              className={`inline-flex ${modalActionSizeClassName} min-w-11 items-center gap-1.5 rounded-lg border border-primary-200 px-3 text-xs font-semibold text-primary-600 lg:min-w-0`}
            >
              Trả hàng NCC
            </DisabledEditTooltip>
          )
        )}
        <PrintTemplateMenu baseHref={printHref} templates={printTemplates} label={t("print.printBtn")} className={`${modalActionSizeClassName} min-w-11 rounded-lg border border-border px-3 text-xs font-semibold text-primary-600 hover:bg-surface-2 lg:min-w-0`} />
        {(canChange || blockedByReturn) && (blockedByReturn ? (
          <DisabledEditTooltip
            reason={t("purchases.errors.hasReturns")}
            className={`inline-flex ${modalActionSizeClassName} min-w-11 items-center gap-1.5 rounded-lg bg-primary-600 px-3 text-xs font-semibold text-white lg:min-w-0`}
          >
            <FilePenLine className="h-3.5 w-3.5" />
            {t("purchases.edit")}
          </DisabledEditTooltip>
        ) : (
          <Link href={Routes.purchaseEdit(purchase.id)} target="_blank" rel="noreferrer" className={`inline-flex ${modalActionSizeClassName} min-w-11 items-center gap-1.5 rounded-lg bg-primary-600 px-3 text-xs font-semibold text-white hover:brightness-110 lg:min-w-0`}>
            <FilePenLine className="h-3.5 w-3.5" />
            {t("purchases.edit")}
          </Link>
        ))}
      </div>
    </div>
  );
}

function InfoLine({
  label,
  value,
  children,
  valueClassName,
  strong,
}: {
  label: string;
  value?: string;
  children?: ReactNode;
  valueClassName?: string;
  strong?: boolean;
}) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className={cn("text-right tabular-nums", strong && "font-semibold", valueClassName)}>
        {children ?? value ?? "—"}
      </span>
    </div>
  );
}
