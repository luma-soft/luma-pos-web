"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Building2, Check, ChevronRight, ListChecks, Plus, Trash2 } from "lucide-react";
import { DocumentTimeField } from "@/components/document-time-field";
import { MobileActionSheet } from "@/components/mobile-detail-nav";
import { ProductRecordLink } from "@/components/product-record-link";
import { QuantityInput } from "@/components/ui/quantity-input";
import { isDeletedProductName } from "@/lib/products/deleted-product";
import { quantityInUnit, type LineUnit } from "@/lib/products/document-line-unit";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import type { ProductOption, StocktakeFormLine } from "./stocktake-form";

type Totals = { matched: number; diffCount: number; diffValue: number };

/**
 * Phones: iOS NativeStocktakeCreateView. "Cancel" + title bar; the products
 * section (count badge, empty state or one card per line with a stepper);
 * a details card (warehouse, note, time); the 2×2 summary; and the bottom
 * "Save draft" / "Balance stock" bar. Products are added from the full-screen
 * product search the parent opens with `onSelectProducts`.
 */
export function StocktakeMobileForm({
  lines,
  totals,
  warehouses,
  warehouseId,
  note,
  occurredAt,
  busy,
  error,
  savedHref,
  onCancel,
  onSelectProducts,
  countUnit,
  unitPicker,
  onQuantityChange,
  onRemove,
  onWarehouseChange,
  onNoteChange,
  onOccurredAtChange,
  onSaveDraft,
  onBalance,
}: {
  lines: StocktakeFormLine[];
  totals: Totals;
  warehouses: { id: string; name: string }[];
  warehouseId: string;
  note: string;
  occurredAt: string;
  busy: "draft" | "balance" | null;
  error: string;
  savedHref: string | null;
  onCancel: () => void;
  onSelectProducts: () => void;
  /** Unit the product is counted in; quantities below are shown and typed in it. */
  countUnit: (product: ProductOption) => LineUnit;
  unitPicker: (product: ProductOption) => ReactNode;
  onQuantityChange: (product: ProductOption, quantity: number) => void;
  onRemove: (productId: string) => void;
  onWarehouseChange: (warehouseId: string) => void;
  onNoteChange: (note: string) => void;
  onOccurredAtChange: (value: string) => void;
  onSaveDraft: () => void;
  onBalance: () => void;
}) {
  const t = useTranslations();
  const tm = useTranslations("stocktakes.mobile");
  const [warehouseSheetOpen, setWarehouseSheetOpen] = useState(false);
  const warehouse = warehouses.find((item) => item.id === warehouseId);
  const locked = lines.length > 0;
  const canSave = lines.length > 0 && !busy && !savedHref;
  const card = "rounded-[18px] bg-surface";
  const selectButton = (
    <button
      type="button"
      onClick={onSelectProducts}
      className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-ios-accent/12 text-[17px] font-semibold text-ios-accent active:opacity-70"
    >
      <Plus className="size-5" strokeWidth={2.4} aria-hidden="true" />
      {tm("selectProducts")}
    </button>
  );

  return (
    <div className="min-h-dvh bg-canvas pb-[calc(env(safe-area-inset-bottom)+5.5rem)] lg:hidden">
      <header className="sticky top-(--keyboard-pan) z-20 bg-canvas/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="grid h-11 grid-cols-[88px_minmax(0,1fr)_88px] items-center px-ios-inset">
          <button type="button" onClick={onCancel} className="justify-self-start text-[17px] text-ios-accent">
            {t("common.cancel")}
          </button>
          <h1 className="truncate text-center text-[17px] font-semibold">{tm("title")}</h1>
        </div>
      </header>

      <div className="space-y-ios-section px-ios-inset pt-ios-section">
        <section className="space-y-ios-section" aria-labelledby="stocktake-products-title">
          <div className="flex items-center justify-between">
            <h2 id="stocktake-products-title" className="text-[20px] font-semibold">{tm("products")}</h2>
            <span className="rounded-full bg-black/[0.06] px-2.5 py-[5px] text-[15px] font-semibold tabular-nums text-ios-label-secondary dark:bg-white/10">
              {formatNumber(lines.length)}
            </span>
          </div>
          {lines.length === 0 ? (
            <div className={cn(card, "flex flex-col items-center gap-3 p-5 text-center")}>
              <span className="grid size-14 place-items-center rounded-[16px] bg-ios-accent/12 text-ios-accent" aria-hidden="true">
                <ListChecks className="size-6" strokeWidth={2.4} />
              </span>
              <p className="text-[17px] font-semibold">{tm("noProducts")}</p>
              <p className="text-[15px] text-ios-label-secondary">{tm("addHint")}</p>
              <div className="w-full pt-1">{selectButton}</div>
            </div>
          ) : (
            <>
              {lines.map((line) => {
                const unit = countUnit(line.product);
                return (
                <article key={line.product.id} className={cn(card, "space-y-3.5 p-4")}>
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <ProductRecordLink
                        productId={line.product.id}
                        unitName={unit.unitName}
                        deleted={isDeletedProductName(line.product.name)}
                        newTab
                        className="line-clamp-2 text-[17px] font-semibold leading-[22px]"
                        linkClassName="text-ios-accent"
                      >
                        {productDisplayName(line.product)}
                      </ProductRecordLink>
                      <p className="text-[12px] text-ios-label-secondary">{tm("systemQty")}</p>
                      <p className="text-[15px] font-medium tabular-nums text-ios-label-secondary">
                        {formatNumber(quantityInUnit(line.product.stock, unit.unitMultiplier))} {unit.unitName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(line.product.id)}
                      aria-label={tm("remove", { product: line.product.name })}
                      data-button-radius="pill"
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-ios-red/8 text-ios-red"
                    >
                      <Trash2 className="size-[18px]" strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex-1 text-[15px] font-medium text-ios-label-secondary">{t("orders.cols.unit")}</span>
                    <div className="flex w-[132px] justify-end text-[15px] font-medium">{unitPicker(line.product)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex-1 text-[15px] font-medium text-ios-label-secondary">{tm("actualQty")}</span>
                    <QuantityInput
                      size="sm"
                      className="w-[132px]"
                      min={0}
                      value={quantityInUnit(line.actualQty, unit.unitMultiplier)}
                      onChange={(quantity) => onQuantityChange(line.product, quantity)}
                      inputLabel={t("common.productQuantity", { product: line.product.name })}
                    />
                  </div>
                </article>
                );
              })}
              {selectButton}
            </>
          )}
        </section>

        <section className={cn(card, "space-y-ios-section p-4")}>
          <button
            type="button"
            onClick={() => setWarehouseSheetOpen(true)}
            disabled={locked || warehouses.length < 2}
            className="flex w-full items-center gap-3 text-left disabled:cursor-default"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-[13px] bg-ios-accent/12 text-ios-accent" aria-hidden="true">
              <Building2 className="size-5" strokeWidth={2.4} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-medium text-ios-label-secondary">{tm("warehouse")}</span>
              <span className={cn("block truncate text-[17px] font-semibold", !warehouse && "text-ios-label-secondary")}>
                {warehouse?.name ?? tm("selectWarehouse")}
              </span>
            </span>
            {!locked && warehouses.length > 1 && <ChevronRight className="size-4 shrink-0 text-ios-label-tertiary" strokeWidth={2.6} aria-hidden="true" />}
          </button>
          {locked && warehouses.length > 1 && <p className="text-[12px] text-ios-label-secondary">{tm("warehouseLocked")}</p>}
          <textarea
            value={note}
            onChange={(event) => onNoteChange(event.target.value)}
            placeholder={tm("note")}
            aria-label={tm("note")}
            rows={2}
            className="block w-full resize-none rounded-[12px] bg-canvas px-3.5 py-3 text-[17px] outline-none placeholder:text-ios-label-tertiary"
          />
          <DocumentTimeField label={t("documentTime.stocktake")} value={occurredAt} onChange={onOccurredAtChange} />
        </section>

        <section className="grid grid-cols-2 gap-ios-section" aria-label={tm("summary")}>
          {[
            { label: t("stocktakes.summary.checked"), value: formatNumber(lines.length), tone: "" },
            { label: t("stocktakes.summary.matched"), value: formatNumber(totals.matched), tone: "text-ios-green" },
            { label: t("stocktakes.summary.diff"), value: formatNumber(totals.diffCount), tone: totals.diffCount > 0 ? "text-ios-orange" : "" },
            {
              label: t("stocktakes.cols.diffValue"),
              value: formatCurrency(totals.diffValue),
              tone: totals.diffValue > 0 ? "text-ios-green" : totals.diffValue < 0 ? "text-ios-red" : "",
            },
          ].map((metric) => (
            <div key={metric.label} className="min-h-[70px] rounded-[14px] bg-surface p-3.5">
              <p className="truncate text-[12px] font-medium text-ios-label-secondary">{metric.label}</p>
              <p className={cn("mt-1.5 truncate text-[17px] font-semibold tabular-nums", metric.tone)}>{metric.value}</p>
            </div>
          ))}
        </section>

        {error && <p role="alert" className="text-[15px] text-ios-red">{error}</p>}
      </div>

      <div className="keyboard-bar fixed inset-x-0 bottom-(--keyboard-inset) z-30 border-t border-black/10 bg-surface px-ios-inset pb-[calc(var(--bottom-safe)+0.75rem)] pt-3 dark:border-white/10">
        {savedHref ? (
          <a href={savedHref} className="flex h-[50px] items-center justify-center rounded-[14px] bg-ios-accent text-[17px] font-semibold text-white">
            {t("stocktakes.openSavedStocktake")}
          </a>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onSaveDraft}
              disabled={!canSave}
              className="h-[50px] rounded-[14px] bg-ios-accent text-[17px] font-semibold text-white disabled:opacity-45"
            >
              {busy === "draft" ? t("common.loading") : tm("saveDraft")}
            </button>
            <button
              type="button"
              onClick={onBalance}
              disabled={!canSave}
              className="h-[50px] rounded-[14px] bg-ios-accent/12 text-[17px] font-semibold text-ios-accent disabled:opacity-45"
            >
              {busy === "balance" ? t("common.loading") : tm("balance")}
            </button>
          </div>
        )}
      </div>

      <MobileActionSheet open={warehouseSheetOpen} onClose={() => setWarehouseSheetOpen(false)} title={tm("warehouse")}>
        <div className="overflow-hidden rounded-[14px] bg-surface">
          {warehouses.map((item) => (
            <button
              key={item.id}
              type="button"
              data-menu-action
              onClick={() => onWarehouseChange(item.id)}
              className="flex min-h-12 w-full items-center gap-3 border-b border-ios-stroke/40 px-4 text-left text-[17px] last:border-b-0"
            >
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              {item.id === warehouseId && <Check className="size-5 text-ios-accent" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </MobileActionSheet>
    </div>
  );
}
