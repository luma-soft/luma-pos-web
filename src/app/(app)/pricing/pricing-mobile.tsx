"use client";

import { Check, ChevronRight, ChevronsUpDown, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { MobileActionSheet } from "@/components/mobile-detail-nav";
import { cn } from "@/lib/utils";
import { isPriceBookReadOnly, systemPriceBookType } from "@/lib/pricing/system-price-books";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { pricingUnitValue } from "./pricing-price-edit";
import { pricingMoneyLabel } from "./pricing-unit-editors";
import type { PricingBook, PricingRow } from "./pricing-table";

const quantity = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(value);

/** The base-unit price of `row` in `book` (the cost book reads the cost price). */
export function pricingBookBasePrice(row: PricingRow, book: PricingBook) {
  return systemPriceBookType(book) === "cost" ? row.costPrice : row.prices[book.id] ?? null;
}

/**
 * iOS NativePriceBookToolbarSection: the selected price book as a picker button
 * (name + up/down chevrons) and the "ƒ" bulk adjustment button beside it.
 */
export function PricingMobileToolbar({
  book,
  canAdjust,
  onPick,
  onBulkAdjust,
}: {
  book: PricingBook;
  canAdjust: boolean;
  onPick: () => void;
  onBulkAdjust: () => void;
}) {
  const t = useTranslations("pricing.mobile");
  const box = "min-h-11 rounded-[10px] border border-ios-stroke/60 bg-surface";
  return (
    <div className="flex items-center gap-ios-search bg-surface px-ios-inset pb-ios-search lg:hidden">
      <button
        type="button"
        onClick={onPick}
        aria-label={t("selectBook")}
        aria-haspopup="dialog"
        className={cn(box, "flex min-w-0 flex-1 items-center gap-2.5 px-3.5 text-left text-[17px]")}
      >
        <span className="min-w-0 flex-1 truncate">{book.name}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-ios-label-secondary" strokeWidth={2.4} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={onBulkAdjust}
        disabled={!canAdjust}
        aria-label={t("bulkAdjust")}
        title={t("bulkAdjust")}
        className={cn(box, "grid size-11 shrink-0 place-items-center", canAdjust ? "text-ios-accent" : "text-ios-label-tertiary")}
      >
        <span className="font-serif text-[22px] italic leading-none" aria-hidden="true">ƒ</span>
      </button>
    </div>
  );
}

/** iOS NativePriceBookFlowSheet: pick the price book; owners can add one. */
export function PricingBookPickerSheet({
  open,
  onClose,
  books,
  selectedId,
  onSelect,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  books: PricingBook[];
  selectedId: string;
  onSelect: (bookId: string) => void;
  onAdd?: (name: string) => Promise<boolean>;
}) {
  const t = useTranslations("pricing");
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const close = () => {
    setAdding(false);
    setName("");
    onClose();
  };
  return (
    <MobileActionSheet open={open} onClose={close} title={t("mobile.books")}>
      <div className="overflow-hidden rounded-[14px] bg-surface">
        {books.map((book) => (
          <button
            key={book.id}
            type="button"
            onClick={() => { onSelect(book.id); close(); }}
            className="flex min-h-12 w-full items-center gap-3 border-b border-ios-stroke/40 px-4 text-left text-[17px] last:border-b-0 active:bg-black/[0.05]"
          >
            <span className="min-w-0 flex-1 truncate">{book.name}</span>
            {isPriceBookReadOnly(book) && <span className="shrink-0 text-[13px] text-ios-label-secondary">{t("mobile.readOnly")}</span>}
            {book.id === selectedId && <Check className="size-5 shrink-0 text-ios-accent" aria-hidden="true" />}
          </button>
        ))}
      </div>
      {onAdd && (
        <div className="mt-ios-section overflow-hidden rounded-[14px] bg-surface">
          {adding ? (
            <form
              className="flex items-center gap-2 px-4 py-2"
              onSubmit={async (event) => {
                event.preventDefault();
                if (!name.trim() || busy) return;
                setBusy(true);
                const ok = await onAdd(name.trim());
                setBusy(false);
                if (ok) close();
              }}
            >
              <input
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder={t("newBookPlaceholder")}
                aria-label={t("newBookPlaceholder")}
                className="min-h-11 min-w-0 flex-1 bg-transparent text-[17px] outline-none"
              />
              <button type="submit" disabled={!name.trim() || busy} className="min-h-11 px-2 text-[17px] font-semibold text-ios-accent disabled:text-ios-label-tertiary">
                {t("mobile.add")}
              </button>
            </form>
          ) : (
            <button type="button" onClick={() => setAdding(true)} className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-[17px] text-ios-accent active:bg-black/[0.05]">
              <Plus className="size-5" aria-hidden="true" />
              {t("addBook")}
            </button>
          )}
        </div>
      )}
    </MobileActionSheet>
  );
}

/**
 * iOS NativePriceBookProductPricingSection row: name, "SKU · unit" and cost on
 * the left; the selected book's price per base unit and per alternate unit on
 * the right. Tapping opens the price editor.
 */
export function PricingMobileSummaryRow({
  row,
  book,
  defaultBookId,
  showCost,
  editable,
  onOpen,
}: {
  row: PricingRow;
  book: PricingBook;
  defaultBookId: string;
  showCost: boolean;
  editable: boolean;
  onOpen: () => void;
}) {
  const t = useTranslations("pricing.mobile");
  const basePrice = pricingBookBasePrice(row, book);
  const alternateUnits = (row.units ?? []).filter((unit) => unit.unitName !== row.baseUnit);
  const priceText = (value: number | null) => value == null ? t("noPrice") : pricingMoneyLabel(value);
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={!editable}
      className="flex w-full items-start gap-3 px-ios-inset py-ios-row text-left active:bg-black/[0.04] disabled:active:bg-transparent"
    >
      <span className="min-w-0 flex-1 space-y-1">
        <span className="line-clamp-2 block text-[17px] leading-[22px]">{productDisplayName(row)}</span>
        <span className="block text-[12px] leading-4 text-ios-label-secondary">{row.sku ? `${row.sku} · ${row.baseUnit}` : row.baseUnit}</span>
        {showCost && row.costPrice != null && (
          <span className="block text-[12px] leading-4 text-ios-label-secondary">
            {t("costPrice")} <span className="tabular-nums">{pricingMoneyLabel(row.costPrice)}</span>
          </span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1.5 text-right">
        <span className={cn("text-[15px] font-semibold tabular-nums leading-5", basePrice == null && "font-normal text-ios-label-secondary")}>
          {row.baseUnit ? `${priceText(basePrice)} / ${row.baseUnit}` : priceText(basePrice)}
        </span>
        {!editable && <span className="text-[12px] leading-4 text-ios-label-secondary">{t("readOnly")}</span>}
        {alternateUnits.map((unit) => (
          <span key={unit.id ?? unit.unitName} className="block">
            <span className="block text-[12px] tabular-nums leading-4">
              {priceText(pricingUnitValue(row, book, defaultBookId, unit.unitName))} / {unit.unitName}
            </span>
            <span className="block text-[11px] leading-[13px] text-ios-label-secondary">
              {t("unitOption", { unit: unit.unitName, qty: quantity(unit.multiplier), base: row.baseUnit })}
            </span>
          </span>
        ))}
      </span>
      {editable && <ChevronRight className="mt-0.5 size-4 shrink-0 self-center text-ios-label-tertiary" strokeWidth={2.4} aria-hidden="true" />}
    </button>
  );
}
