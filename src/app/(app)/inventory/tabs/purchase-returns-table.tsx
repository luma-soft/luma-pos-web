"use client";

import { isDeletedProductName } from "@/lib/products/deleted-product";
import { ProductRecordLink } from "@/components/product-record-link";
import { useMobileLoadMore, type LoadMoreSource } from "@/components/mobile-load-more";
import { productLineDisplayName } from "@/lib/products/variant-presentation";

import { useState, type ReactNode } from "react";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobilePurchaseReturnDetail, PurchaseReturnMobileRow } from "./purchase-return-mobile";
import { QuickEditDate, QuickEditNoteButton } from "@/components/document-quick-edit";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import { useTranslations } from "next-intl";
import { DataTableShell, type DataTableColumn } from "@/components/data-table";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import type { getPurchaseReturns } from "@/lib/data/purchase-returns";

import { InventoryDocumentActions } from "./inventory-document-actions";

type PurchaseReturnRow = Awaited<ReturnType<typeof getPurchaseReturns>>["rows"][number];

function statusClass(status: string) {
  if (status === "draft") return "bg-warn-soft text-warn";
  return "bg-ok-soft text-ok";
}

function purchaseReturnLinePricing(item: PurchaseReturnRow["items"][number]) {
  const unitCost = Number(item.unitCost);
  const quantity = Number(item.quantity);
  const sourceQuantity = Number(item.sourceQuantity ?? 0);
  const sourceMultiplier = Number(item.sourceUnitMultiplier) || 1;
  const returnMultiplier = Number(item.unitMultiplier) || 1;
  const discountPerUnit = !item.purchaseOrderItemId || sourceQuantity <= 0
    ? 0
    : item.sourceDiscountMode === "pct" && item.sourceDiscountInput != null
      ? unitCost * Number(item.sourceDiscountInput) / 100
      : Number(item.sourceDiscount ?? 0) / sourceQuantity * returnMultiplier / sourceMultiplier;
  return {
    discount: Math.max(0, Math.min(unitCost, discountPerUnit)) * quantity,
    unitCostAfterDiscount: Math.max(0, unitCost - discountPerUnit),
    discountPercentage: item.purchaseOrderItemId && item.sourceDiscountMode === "pct" && item.sourceDiscountInput != null
      ? Number(item.sourceDiscountInput)
      : null,
  };
}

export function PurchaseReturnsTable({ rows: serverRows, loadMore, capabilities }: { rows: PurchaseReturnRow[];
  /** Phones: append further pages automatically (desktop keeps pagination). */
  loadMore?: LoadMoreSource<PurchaseReturnRow>; capabilities?: { canEdit: boolean; canDelete: boolean } }) {
  const { rows, footer: loadMoreFooter } = useMobileLoadMore(serverRows, loadMore, (row) => row.id);
  const t = useTranslations();
  const phone = usePhoneLayout();
  const [openId, setOpenId] = useState<string | null>(null);
  const openRow = phone ? rows.find((row) => row.id === openId) ?? null : null;
  const columns: DataTableColumn<PurchaseReturnRow>[] = [
    { key: "code", label: t("purchaseReturns.cols.code"), required: true, render: (row) => <span className="font-semibold text-primary-600">{row.code}</span> },
    { key: "time", label: t("purchaseReturns.cols.time"), defaultVisible: true, render: (row) => <span className="text-slate-500">{formatDate(row.createdAt)}</span> },
    { key: "supplier", label: t("purchaseReturns.cols.supplier"), defaultVisible: true, wrap: true, render: (row) => <PartnerDetailLink kind="supplier" partnerId={row.supplierId} name={row.supplierName} openInCurrentTab className="whitespace-normal break-words" /> },
    { key: "subtotal", label: t("purchaseReturns.cols.subtotal"), defaultVisible: true, align: "right", render: (row) => formatCurrency(Number(row.subtotal)) },
    { key: "discount", label: t("purchaseReturns.cols.discount"), defaultVisible: true, align: "right", render: (row) => Number(row.discount) > 0 ? formatCurrency(Number(row.discount)) : "—" },
    { key: "tax", label: t("purchaseReturns.cols.tax"), defaultVisible: true, align: "right", render: (row) => Number(row.tax) > 0 ? formatCurrency(Number(row.tax)) : "—" },
    { key: "totalRefund", label: t("purchaseReturns.cols.totalRefund"), defaultVisible: true, align: "right", cellClassName: "font-semibold", render: (row) => formatCurrency(Number(row.totalRefund)) },
    { key: "status", label: t("orders.cols.status"), defaultVisible: true, render: (row) => <StatusBadge status={row.status} /> },
  ];

  return (
    <>
    <DataTableShell
      tableId="inventory.purchaseReturns"
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      minWidth="1180px"
      renderDetail={(row) => <ExpandedPurchaseReturn row={row} />}
      detailSize="full"
      detailFooter={(row) => (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <span className="text-slate-500">{t("purchaseReturns.cols.totalRefund")}</span>
            <span className="ml-3 font-semibold tabular-nums">{formatCurrency(Number(row.totalRefund))}</span>
          </div>
          <InventoryDocumentActions kind="purchase-returns" id={row.id} code={row.code} capabilities={capabilities} inFooter />
        </div>
      )}
      mobileListClassName="max-lg:-mx-4 max-lg:space-y-0 max-lg:bg-surface"
      mobileRowClassName="max-lg:rounded-none max-lg:border-0 max-lg:bg-[linear-gradient(var(--color-border),var(--color-border))] max-lg:bg-[length:calc(100%-70px)_1px] max-lg:bg-right-bottom max-lg:bg-no-repeat"
      // Phones push PurchaseReturnDetailView instead of expanding the row.
      renderMobileRow={({ row }) => <PurchaseReturnMobileRow row={row} onOpen={() => setOpenId(row.id)} />}
    />
    {loadMoreFooter}
    {openRow && <MobilePurchaseReturnDetail row={openRow} capabilities={capabilities} onBack={() => setOpenId(null)} />}
    </>
  );
}

function StatusBadge({ status }: { status: string }) {
  const t = useTranslations();
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", statusClass(status))}>
      {t(`purchaseReturns.status.${status}` as never)}
    </span>
  );
}

function ExpandedPurchaseReturn({ row }: { row: PurchaseReturnRow }) {
  const t = useTranslations();
  return (
    <div className="border-t border-border-soft bg-surface px-4 py-4">
      <div className="grid min-w-0 gap-4">
        <div className="grid min-w-0 gap-4 rounded-lg border border-border-soft bg-canvas p-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <Info label={t("purchaseReturns.cols.supplier")} value={<PartnerDetailLink kind="supplier" partnerId={row.supplierId} name={row.supplierName} openInCurrentTab />} />
          <Info label={t("purchaseReturns.refundAmount")} value={formatCurrency(Number(row.refundAmount))} />
          <Info label={t("purchaseReturns.debtAmount")} value={formatCurrency(Number(row.debtAmount))} />
          <Info label={t("purchaseReturns.settlementLabel")} value={t(`purchaseReturns.settlement.${row.settlementStatus}` as never)} />
          {row.createdByName && <Info label={t("purchases.detail.receiver")} value={row.createdByName} />}
          <Info label={t("purchaseReturns.cols.time")} value={<QuickEditDate kind="purchase_return" id={row.id} value={row.createdAt} className="-my-1.5" />} />
          <Info
            label={t("purchases.detail.note")}
            value={(
              <span className="flex items-start gap-1">
                <span className={cn("min-w-0 whitespace-pre-wrap", !row.note && "font-normal text-slate-400")}>{row.note || t("documentQuickEdit.noNote")}</span>
                <QuickEditNoteButton kind="purchase_return" id={row.id} note={row.note} className="-my-1.5" />
              </span>
            )}
          />
        </div>
        <div className="divide-y divide-border-soft overflow-hidden rounded-lg border border-border lg:hidden" data-mobile-audit="inventory-purchase-return-items">
          {row.items.map((item) => {
            const pricing = purchaseReturnLinePricing(item);
            return (
            <article key={item.id} className="space-y-2 p-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <ProductRecordLink
                  productId={item.productId}
                  unitName={item.unitName}
                  deleted={isDeletedProductName(item.productName)}
                  newTab
                  className="inline-flex min-h-11 min-w-11 flex-1 items-center break-words font-semibold"
                  linkClassName="text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  {productLineDisplayName(item)}
                </ProductRecordLink>
                <div className="shrink-0 font-semibold tabular-nums">{formatCurrency(Number(item.total))}</div>
              </div>
              <div className="text-xs text-slate-500">{item.sku} · {formatNumber(Number(item.quantity))} {item.unitName}</div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <span>{t("purchaseReturns.cols.unitCost")}: <b className="tabular-nums">{formatCurrency(Number(item.unitCost))}</b></span>
                <span className="text-right">{t("orders.cols.discount")}: <b className="tabular-nums">{pricing.discount > 0 ? <>{pricing.discountPercentage != null && `${formatNumber(pricing.discountPercentage)}% · `}{formatCurrency(pricing.discount)}</> : "—"}</b></span>
                <span>{t("orders.cols.unitPriceAfterDiscount")}: <b className="tabular-nums">{formatCurrency(pricing.unitCostAfterDiscount)}</b></span>
                <span className="text-right">{t("purchaseReturns.cols.returnUnitCost")}: <b className="tabular-nums">{formatCurrency(Number(item.returnUnitCost))}</b></span>
              </div>
            </article>
            );
          })}
        </div>
        <div className="hidden min-w-0 overflow-x-auto rounded-lg border border-border lg:block">
          <table className="w-full min-w-[980px] text-sm [&_th]:whitespace-nowrap [&_td:not(:nth-child(2))]:whitespace-nowrap">
            <thead>
              <tr className="bg-canvas text-left text-xs uppercase text-slate-500">
                <th className="px-3 py-2.5 font-semibold">{t("products.fields.sku")}</th>
                <th className="px-3 py-2.5 font-semibold">{t("orders.cols.product")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("purchaseReturns.cols.qty")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("purchaseReturns.cols.unitCost")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("orders.cols.discount")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("orders.cols.unitPriceAfterDiscount")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("purchaseReturns.cols.returnUnitCost")}</th>
                <th className="px-3 py-2.5 font-semibold text-right">{t("orders.cols.lineTotal")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {row.items.map((item) => {
                const pricing = purchaseReturnLinePricing(item);
                return (
                  <tr key={item.id}>
                    <td className="px-3 py-3">
                      <ProductRecordLink productId={item.productId} unitName={item.unitName} deleted={isDeletedProductName(item.productName)} newTab className="font-medium" linkClassName="text-primary-600 hover:underline">{item.sku}</ProductRecordLink>
                    </td>
                    <td className="px-3 py-3">
                      <div className="min-w-40 break-words font-medium">{productLineDisplayName(item)}</div>
                      <div className="text-xs text-slate-400">{item.unitName}</div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatNumber(Number(item.quantity))}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(Number(item.unitCost))}</td>
                    <td className="px-3 py-3 text-right tabular-nums text-slate-500">{pricing.discount > 0 ? <>{pricing.discountPercentage != null && <div>{formatNumber(pricing.discountPercentage)}%</div>}{formatCurrency(pricing.discount)}</> : "—"}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(pricing.unitCostAfterDiscount)}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{formatCurrency(Number(item.returnUnitCost))}</td>
                    <td className="px-3 py-3 text-right tabular-nums font-semibold">{formatCurrency(Number(item.total))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <span className="block text-xs text-slate-500">{label}</span>
      <span className="block break-words font-medium tabular-nums">{value}</span>
    </div>
  );
}
