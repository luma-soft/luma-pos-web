"use client";

import { Check, ChevronRight, ChevronsUpDown, Pencil, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { MobileActionSheet } from "@/components/mobile-detail-nav";
import { cn } from "@/lib/utils";
import { priceBookStatus } from "@/lib/pricing/price-book-rules";
import { isPriceBookReadOnly, isSystemPriceBook, systemPriceBookType } from "@/lib/pricing/system-price-books";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { pricingUnitValue } from "./pricing-price-edit";
import { pricingMoneyLabel } from "./pricing-unit-editors";
import type { PricingBook, PricingRow } from "./pricing-table";

const quantity = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(value);

/** The base-unit price of `row` in `book` (the cost book reads the cost price). */
export function pricingBookBasePrice(row: PricingRow, book: PricingBook) {
  return systemPriceBookType(book) === "cost" ? row.costPrice : row.prices[book.id] ?? row.formulaPrices?.[book.id] ?? null;
}

/** Why a price book is not on the POS now; nothing while it is in use. */
export function PriceBookStateTag({ book }: { book: PricingBook }) {
  const t = useTranslations("pricing.form.state");
  const [now] = useState(() => Date.now());
  const status = priceBookStatus(book, now);
  if (status === "active") return null;
  return <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-slate-500 max-lg:bg-canvas">{t(status)}</span>;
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
        <PriceBookStateTag book={book} />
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

/** iOS NativePriceBookFlowSheet: pick the price book; owners can add or edit one. */
export function PricingBookPickerSheet({
  open,
  onClose,
  books,
  selectedId,
  onSelect,
  onAdd,
  onEdit,
}: {
  open: boolean;
  onClose: () => void;
  books: PricingBook[];
  selectedId: string;
  onSelect: (bookId: string) => void;
  onAdd?: () => void;
  onEdit?: (book: PricingBook) => void;
}) {
  const t = useTranslations("pricing");
  return (
    <MobileActionSheet open={open} onClose={onClose} title={t("mobile.books")}>
      <div className="overflow-hidden rounded-[14px] bg-surface">
        {books.map((book) => (
          <div key={book.id} className="flex min-h-12 items-center border-b border-ios-stroke/40 last:border-b-0">
            <button
              type="button"
              onClick={() => { onSelect(book.id); onClose(); }}
              className="flex min-h-12 min-w-0 flex-1 items-center gap-3 px-4 text-left text-[17px] active:bg-black/[0.05]"
            >
              <span className="min-w-0 flex-1 truncate">{book.name}</span>
              <PriceBookStateTag book={book} />
              {isPriceBookReadOnly(book) && <span className="shrink-0 text-[13px] text-ios-label-secondary">{t("mobile.readOnly")}</span>}
              {book.id === selectedId && <Check className="size-5 shrink-0 text-ios-accent" aria-hidden="true" />}
            </button>
            {onEdit && !isSystemPriceBook(book) && (
              <button
                type="button"
                onClick={() => { onClose(); onEdit(book); }}
                aria-label={t("form.edit", { name: book.name })}
                className="grid size-12 shrink-0 place-items-center text-ios-accent active:bg-black/[0.05]"
              >
                <Pencil className="size-[18px]" aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
      </div>
      {onAdd && (
        <div className="mt-ios-section overflow-hidden rounded-[14px] bg-surface">
          <button type="button" onClick={() => { onClose(); onAdd(); }} className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-[17px] text-ios-accent active:bg-black/[0.05]">
            <Plus className="size-5" aria-hidden="true" />
            {t("addBook")}
          </button>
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
  const byFormulaLabel = useTranslations("pricing.form")("byFormula");
  const basePrice = pricingBookBasePrice(row, book);
  const byFormula = row.prices[book.id] == null && row.formulaPrices?.[book.id] != null;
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
        {byFormula && <span className="text-[12px] leading-4 text-ios-label-secondary">{byFormulaLabel}</span>}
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
