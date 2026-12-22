"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Calculator, Check, ChevronDown, Loader2, Pencil, Plus, X } from "lucide-react";
import { settleAction } from "@/lib/settle-action";
import { cn } from "@/lib/utils";
import { DataTableShell, stopRowToggle, type DataTableColumn } from "@/components/data-table";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { createPriceBook, renamePriceBook, deletePriceBook, setProductPrice, setProductCostPrice, applyPriceFormulaAll, type PriceFormulaBase } from "@/lib/actions/price-books";
import { comparePriceBooks, isPriceBookReadOnly, isSystemPriceBook, systemPriceBookType, type SystemPriceBookType } from "@/lib/pricing/system-price-books";
import { reconcilePricingRows } from "./pricing-rows";
import { preparePricingPriceEdit, resolvePricingPriceEdit, type PricingPriceEdit } from "./pricing-price-edit";
import { PricingUnitEditors, pricingMoneyLabel } from "./pricing-unit-editors";
import type { PriceFormulaFilters } from "@/lib/pricing/price-edit";
import { formulaPrice, type UnitPriceMode } from "@/lib/pricing/price-edit-math";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { UnitPriceConfirmation } from "../products/new/unit-price-confirmation";
import type { EditablePriceUnit, UnitPriceChoice, UnitPricingSnapshot } from "@/lib/products/unit-price-edit";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { MobileActionSheet } from "@/components/mobile-detail-nav";
import { PricingBookPickerSheet, PricingMobileSummaryRow, PricingMobileToolbar } from "./pricing-mobile";

export interface PricingBook {
  id: string;
  name: string;
  isDefault: boolean;
  sortOrder: number;
  systemType?: SystemPriceBookType | null;
  costBased?: boolean;
}
export interface PricingRow {
  id: string;
  sku: string;
  name: string;
  variantName?: string | null;
  specs?: unknown;
  baseUnit: string;
  units?: EditablePriceUnit[];
  costPrice: number | null;
  lastPurchase: number | null;
  prices: Record<string, number | null>;
}

type PriceEditorLabels = {
  formulaTitle: string;
  belowCost: string;
  noData: string;
};

function priceColumnWidth(book: PricingBook): number {
  switch (systemPriceBookType(book)) {
    case "cost": return 130;
    case "purchase": return 160;
    case "list": return 190;
    default: return 170;
  }
}

function pricingInputWidthClass(book: PricingBook): "w-28" | "w-32" {
  return systemPriceBookType(book) === "list" ? "w-32" : "w-28";
}

function pricingQuantity(value: number): string {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(value);
}

function PricingBookLabel({ book }: { book: PricingBook }) {
  const type = systemPriceBookType(book);
  const description = type === "purchase"
    ? "Đơn giá sau chiết khấu nhà cung cấp của lần nhập đã nhận gần nhất, chưa gồm thuế và phí."
    : type === "list"
      ? "Giá niêm yết công ty, dùng làm giá gốc để chiết khấu cho khách. Cập nhật độc lập với chiết khấu nhập hàng."
      : undefined;
  return description ? <span tabIndex={0} title={description} className="cursor-help underline decoration-dotted underline-offset-4">{book.name}</span> : book.name;
}

function PriceBookBaseEditor({
  row,
  book,
  defaultBookId,
  saving,
  saved,
  mobile = false,
  canEditCostPrice = false,
  labels,
  onOpenFormula,
  onChange,
  onCommit,
}: {
  row: PricingRow;
  book: PricingBook;
  defaultBookId: string;
  saving: boolean;
  saved: boolean;
  mobile?: boolean;
  canEditCostPrice?: boolean;
  labels: PriceEditorLabels;
  onOpenFormula: () => void;
  onChange: (value: number | null) => void;
  onCommit: (value: number | null) => void;
}) {
  const costSource = systemPriceBookType(book) === "cost";
  const value = costSource ? row.costPrice : row.prices[book.id];
  if (isPriceBookReadOnly(book) && !(costSource && canEditCostPrice)) {
    return (
      <span
        aria-label={book.name}
        className={cn("block py-2 text-sm tabular-nums", mobile ? "font-semibold" : "text-right", value == null && "text-slate-500")}
      >
        {value == null ? labels.noData : pricingMoneyLabel(value)}
      </span>
    );
  }
  const catalogue = systemPriceBookType(book) === "list";
  const inputWidthClass = pricingInputWidthClass(book);
  const fallback = !isSystemPriceBook(book) && book.id !== defaultBookId && value == null;
  const belowCost = !costSource && row.costPrice != null && value != null && value > 0 && value < row.costPrice;

  return (
    <div
      className={cn(
        "relative flex min-w-0 items-center gap-2 group/cell",
        !mobile && "inline-flex gap-1",
      )}
      onClick={stopRowToggle}
    >
      {!costSource && <button
        type="button"
        onClick={onOpenFormula}
        title={labels.formulaTitle}
        aria-label={`${labels.formulaTitle}: ${book.name}`}
        className={cn(
          "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-slate-400 hover:text-primary-600",
          !mobile && "lg:min-h-0 lg:min-w-0 lg:p-1 lg:opacity-0 lg:group-hover/cell:opacity-100",
        )}
      >
        <Calculator className="h-3.5 w-3.5" />
      </button>}
      <div className={cn("relative min-w-0", mobile ? "flex-1" : inputWidthClass)}>
        <MoneyInput
          decimals={2}
          value={value ?? ""}
          placeholder={fallback ? pricingMoneyLabel(row.prices[defaultBookId] ?? 0) : catalogue ? labels.noData : "—"}
          onChange={onChange}
          disabled={saving}
          onKeyDown={(event) => {
            if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); }
          }}
          onBlur={() => {
            const next = value == null
              ? (costSource || book.id === defaultBookId ? 0 : null)
              : Math.max(0, value);
            onCommit(next);
          }}
          className={cn(
            "w-full border bg-surface text-right text-sm tabular-nums",
            mobile ? "rounded-lg pl-2 pr-3" : "rounded-md py-1.5 pl-2 pr-2",
            (saving || saved) && "pl-7",
            belowCost ? "border-red-400 text-er" : "border-slate-200 dark:border-slate-700",
            fallback && "text-slate-400",
          )}
          title={belowCost ? labels.belowCost : undefined}
          aria-label={book.name}
        />
        {/* Keep save feedback inside the field: table cells clip overflow. */}
        {(saving || saved) && (
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2" aria-hidden="true">
            {saving
              ? <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
              : <Check className="h-3.5 w-3.5 text-ok" />}
          </span>
        )}
      </div>
    </div>
  );
}

export function PriceBookEditor(props: Parameters<typeof PriceBookBaseEditor>[0] & { onUnitCommit?: (value: number | null, unitName: string) => void; showAlternateUnits?: boolean }) {
  const showAlternateUnits = props.showAlternateUnits ?? true;
  const hasAlternates = showAlternateUnits && systemPriceBookType(props.book) !== "cost" && props.row.units?.some((unit) => unit.unitName !== props.row.baseUnit);
  return <div className="min-w-0">
    {hasAlternates && <p className="mb-1 text-left text-xs font-semibold">{props.row.baseUnit} <span className="font-normal text-slate-500">· Đơn vị gốc</span></p>}
    <div className="min-h-11"><PriceBookBaseEditor {...props} /></div>
    {showAlternateUnits && systemPriceBookType(props.book) !== "cost" && <PricingUnitEditors row={props.row} book={props.book} retailId={props.defaultBookId} disabled={props.saving}
      onCommit={(value, unitName) => props.onUnitCommit?.(value, unitName)} />}
  </div>;
}

export function PricingTable({ books: initialBooks, rows: initialRows, total, resetScrollKey, canViewPurchasePrices = false, canEditCostPrice = false, filters = {} }: { books: PricingBook[]; rows: PricingRow[]; total: number; resetScrollKey?: string | number; canViewPurchasePrices?: boolean; canEditCostPrice?: boolean; filters?: PriceFormulaFilters }) {
  const t = useTranslations();
  const router = useRouter();
  const { confirm: confirmDialog } = useConfirmDialog();
  const [books, setBooks] = useState(() => [...initialBooks].sort(comparePriceBooks));
  const [rows, setRows] = useState(initialRows);
  const [previousRows, setPreviousRows] = useState(initialRows);
  const [committedRows, setCommittedRows] = useState(initialRows);
  const [pendingPriceEdit, setPendingPriceEdit] = useState<NonNullable<ReturnType<typeof preparePricingPriceEdit>> | null>(null);
  const savingCellsRef = useRef(new Set<string>());
  const staleRowsRef = useRef(new Set<string>());
  const [error, setError] = useState("");
  const [savingCell, setSavingCell] = useState<Set<string>>(new Set());
  const [savedCell, setSavedCell] = useState<Set<string>>(new Set());
  const [visibleColumnKeys, setVisibleColumnKeys] = useState<Set<string> | undefined>();

  // Revalidation must refresh prices without replacing the scroll container.
  // Keep edits in other cells if a save response arrives while the user types.
  if (previousRows !== initialRows) {
    setPreviousRows(initialRows);
    setRows(reconcilePricingRows(rows, previousRows, initialRows));
    setCommittedRows(initialRows);
  }
  useEffect(() => { staleRowsRef.current.clear(); }, [initialRows]);

  // popover "Đặt giá theo công thức"
  const [formula, setFormula] = useState<{ rowId: string; bookId: string } | null>(null);
  const [fBase, setFBase] = useState<PriceFormulaBase>("current");
  const [fOp, setFOp] = useState<"+" | "-">("+");
  const [fAmount, setFAmount] = useState(0);
  const [fUnit, setFUnit] = useState<"vnd" | "pct">("pct");
  const [fAll, setFAll] = useState(false);
  const [fMode, setFMode] = useState<UnitPriceMode>("keep");
  const [applying, setApplying] = useState(false);

  function openFormula(rowId: string, bookId: string) {
    const book = books.find((item) => item.id === bookId);
    if (!book || isPriceBookReadOnly(book)) return;
    setError("");
    setFBase("current"); setFOp("+"); setFAmount(0); setFUnit("pct"); setFAll(false); setFMode("keep");
    setFormula({ rowId, bookId });
  }
  function computeNew(row: PricingRow, bookId: string): number | null {
    if ((fBase === "cost" || fBase === "lastPurchase") && !canViewPurchasePrices) return null;
    const book = books.find((item) => item.id === bookId);
    const base = fBase === "cost" ? row.costPrice
      : fBase === "lastPurchase" ? row.lastPurchase
      : fBase === "list" ? row.prices[listBookId] ?? null
      : (row.prices[bookId] ?? (book && systemPriceBookType(book) === "list" ? null : row.prices[defaultBookId] ?? 0));
    if (base == null) return null;
    return formulaPrice(base, fOp, fAmount, fUnit);
  }
  async function applyFormula(row: PricingRow, bookId: string) {
    const book = books.find((item) => item.id === bookId);
    const nextPrice = computeNew(row, bookId);
    if (!book || isPriceBookReadOnly(book) || (!fAll && nextPrice == null)) return;
    if (fAll) {
      const sourceLabel = fBase === "current" ? "giá hiện tại" : fBase === "cost" ? "giá vốn" : fBase === "lastPurchase" ? "giá nhập cuối" : books.find((item) => item.id === listBookId)?.name ?? "giá niêm yết";
      const adjustment = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(fAmount);
      const approved = await confirmDialog({ title: "Xác nhận cập nhật bảng giá",
        description: `Giá mới = ${sourceLabel} ${fOp === "-" ? "−" : "+"} ${adjustment} ${fUnit === "pct" ? "%" : "đ"}.\nÁp dụng cho tối đa ${total} sản phẩm thuộc bộ lọc hiện tại, trên mọi trang, trong ${book.name}. Chỉ hàng đang bán có giá nền được cập nhật.${book.isDefault ? fMode === "sync" ? " Đồng bộ theo tỷ lệ sẽ xóa tất cả giá riêng theo đơn vị của các sản phẩm được cập nhật." : " Giữ nguyên giá riêng theo đơn vị; giá quy đổi theo giá gốc mới." : " Giá sẽ đổi cho mọi đơn vị của sản phẩm theo quy tắc của bảng giá."} Chứng từ đã lập không thay đổi.`,
        confirmLabel: "Xác nhận áp dụng", cancelLabel: "Quay lại", variant: "warning" });
      if (!approved) return;
      setApplying(true); setError("");
      try {
        const res = await applyPriceFormulaAll({ priceBookId: bookId, base: fBase, op: fOp, amount: fAmount, unit: fUnit, filters, unitPriceMode: book.isDefault ? fMode : "keep" });
        if (res.ok) { setFormula(null); router.refresh(); }
        else setError(t(res.error as never));
      } catch { setError(t("errors.serverError")); }
      finally { setApplying(false); }
    } else {
      setFormula(null);
      await requestSaveCell(row, bookId, nextPrice, row.baseUnit, true);
    }
  }

  // quản lý bảng giá
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<PricingBook | null>(null);
  const [deletingBook, setDeletingBook] = useState(false);
  const deleteDialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({
    open: deleteCandidate !== null,
    onEscape: () => {
      if (!deletingBook) setDeleteCandidate(null);
    },
    elementRef: deleteDialogRef,
  });
  const [bookMenuOpen, setBookMenuOpen] = useState(false);
  const bookMenuRef = useRef<HTMLDivElement>(null);

  const defaultBookId = books.find((b) => b.isDefault)?.id ?? books[0]?.id ?? "";
  // Phones (iOS NativePriceBooksView): one selected book, read-only rows, and a
  // price editor sheet per product instead of inline inputs for every book.
  const [mobileBookId, setMobileBookId] = useState("");
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const mobileBook = books.find((b) => b.id === mobileBookId) ?? books.find((b) => b.id === defaultBookId) ?? books[0];
  const mobileBookEditable = (book: PricingBook | undefined) =>
    Boolean(book) && (!isPriceBookReadOnly(book!) || (systemPriceBookType(book!) === "cost" && canEditCostPrice));
  const listBookId = books.find((b) => systemPriceBookType(b) === "list")?.id ?? "";
  const cellKey = (rowId: string, bookId: string) => `${rowId}:${bookId}`;
  const formulaRow = formula ? committedRows.find((row) => row.id === formula.rowId) : null;
  const formulaBook = formula ? books.find((book) => book.id === formula.bookId) : null;

  useEffect(() => {
    if (!bookMenuOpen) return;

    function closeBookMenu(event: MouseEvent) {
      if (!bookMenuRef.current?.contains(event.target as Node)) setBookMenuOpen(false);
    }

    function closeBookMenuWithKeyboard(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setBookMenuOpen(false);
    }

    document.addEventListener("mousedown", closeBookMenu);
    document.addEventListener("keydown", closeBookMenuWithKeyboard);
    return () => {
      document.removeEventListener("mousedown", closeBookMenu);
      document.removeEventListener("keydown", closeBookMenuWithKeyboard);
    };
  }, [bookMenuOpen]);

  async function addMobileBook(name: string) {
    setError("");
    const res = await settleAction(createPriceBook(name));
    if (!res.ok) {
      setError(t(res.error as never));
      return false;
    }
    setBooks((b) => [...b, { id: res.data.id, name: res.data.name, isDefault: false, sortOrder: b.length }]);
    setRows((rs) => rs.map((r) => ({ ...r, prices: { ...r.prices, [res.data.id]: null } })));
    setMobileBookId(res.data.id);
    return true;
  }

  function openMobileBulkAdjust() {
    const first = rows[0];
    if (!first || !mobileBook || isPriceBookReadOnly(mobileBook)) return;
    openFormula(first.id, mobileBook.id);
    setFAll(true);
  }

  async function addBook() {
    const name = newName.trim();
    if (!name) { setCreating(false); return; }
    setError("");
    const res = await settleAction(createPriceBook(name));
    if (res.ok) {
      setBooks((b) => [...b, { id: res.data.id, name: res.data.name, isDefault: false, sortOrder: b.length }]);
      setRows((rs) => rs.map((r) => ({ ...r, prices: { ...r.prices, [res.data.id]: null } })));
      setNewName("");
      setCreating(false);
    } else setError(t(res.error as never));
  }

  async function rename(id: string, name: string) {
    const book = books.find((item) => item.id === id);
    if (!book || isSystemPriceBook(book)) return;
    setEditing(null);
    const n = name.trim();
    if (!n) return;
    setBooks((b) => b.map((x) => (x.id === id ? { ...x, name: n } : x)));
    const res = await settleAction(renamePriceBook(id, n));
    if (!res.ok) setError(t(res.error as never));
  }

  async function removeBook(id: string) {
    const book = books.find((item) => item.id === id);
    if (!book || isSystemPriceBook(book)) return;
    setError("");
    const res = await settleAction(deletePriceBook(id));
    if (res.ok) {
      setBooks((b) => b.filter((x) => x.id !== id));
      setRows((rs) => rs.map((r) => { const p = { ...r.prices }; delete p[id]; return { ...r, prices: p }; }));
      setDeleteCandidate(null);
    } else setError(t(res.error as never));
  }

  async function confirmRemoveBook() {
    if (!deleteCandidate) return;
    setDeletingBook(true);
    await removeBook(deleteCandidate.id);
    setDeletingBook(false);
  }

  async function saveCell(edit: PricingPriceEdit, mode: UnitPriceChoice = "keep", source: string | null = "base") {
    const { row, bookId } = edit;
    const k = cellKey(row.id, bookId);
    if (savingCellsRef.current.has(k) || staleRowsRef.current.has(row.id)) return;
    const resolved = resolvePricingPriceEdit(edit, mode, source);
    savingCellsRef.current.add(k);
    setSavingCell((s) => new Set(s).add(k));
    setSavedCell((s) => { const n = new Set(s); n.delete(k); return n; });
    setError("");
    try {
      const res = await setProductPrice(resolved.payload);
      if (!res.ok) throw new Error(res.error);
      const acknowledge = (current: PricingRow[]) => current.map((r) => r.id === row.id ? {
        ...r, prices: { ...r.prices, [bookId]: resolved.row.prices[bookId] }, units: resolved.row.units,
      } : r);
      setCommittedRows(acknowledge);
      setRows(acknowledge);
      setSavedCell((s) => new Set(s).add(k));
      setTimeout(() => setSavedCell((s) => { const n = new Set(s); n.delete(k); return n; }), 1500);
    } catch (cause) {
      updateCell(row.id, bookId, row.prices[bookId] ?? null);
      const message = cause instanceof Error && /^(errors|pricing\.errors)\./.test(cause.message) ? cause.message : "errors.serverError";
      setError(t(message as never));
      if (message === "pricing.errors.priceChanged") {
        staleRowsRef.current.add(row.id);
        router.refresh();
      }
    } finally {
      savingCellsRef.current.delete(k);
      setSavingCell((s) => { const n = new Set(s); n.delete(k); return n; });
    }
  }

  async function requestSaveCell(row: PricingRow, bookId: string, value: number | null, unitName = row.baseUnit, forceConfirmation = false) {
    if (pendingPriceEdit || savingCellsRef.current.has(cellKey(row.id, bookId)) || staleRowsRef.current.has(row.id)) return;
    const committed = committedRows.find((candidate) => candidate.id === row.id);
    if (!committed) return;
    try {
      const edit = preparePricingPriceEdit(committed, books, bookId, value, unitName, forceConfirmation);
      if (!edit) {
        updateCell(row.id, bookId, committed.prices[bookId] ?? null);
        return;
      }
      if (edit.required) setPendingPriceEdit(edit);
      else await saveCell(edit);
    } catch {
      updateCell(row.id, bookId, committed.prices[bookId] ?? null);
      setError(t("errors.invalidData"));
    }
  }

  function cancelPriceEdit() {
    if (!pendingPriceEdit) return;
    updateCell(pendingPriceEdit.row.id, pendingPriceEdit.bookId, pendingPriceEdit.row.prices[pendingPriceEdit.bookId] ?? null);
    setPendingPriceEdit(null);
  }

  function confirmPriceEdit(_draft: UnitPricingSnapshot, mode: UnitPriceChoice, source: string | null) {
    if (!pendingPriceEdit) return;
    setPendingPriceEdit(null);
    void saveCell(pendingPriceEdit, mode, source);
  }

  function updateCell(rowId: string, bookId: string, value: number | null) {
    const book = books.find((item) => item.id === bookId);
    if (!book || isPriceBookReadOnly(book)) return;
    setRows((current) =>
      current.map((row) =>
        row.id === rowId
          ? { ...row, prices: { ...row.prices, [bookId]: value } }
          : row
      )
    );
  }

  function updateCostCell(rowId: string, value: number | null) {
    const costBook = books.find((book) => systemPriceBookType(book) === "cost");
    if (!canEditCostPrice || !costBook) return;
    setRows((current) => current.map((row) => row.id === rowId
      ? { ...row, costPrice: value, prices: { ...row.prices, [costBook.id]: value } }
      : row));
  }

  async function requestSaveCostPrice(row: PricingRow, value: number | null) {
    const costBook = books.find((book) => systemPriceBookType(book) === "cost");
    const committed = committedRows.find((candidate) => candidate.id === row.id);
    if (!canEditCostPrice || !costBook || !committed) return;
    const next = Math.max(0, value ?? 0);
    const key = cellKey(row.id, costBook.id);
    if (next === committed.costPrice) {
      updateCostCell(row.id, committed.costPrice);
      return;
    }
    if (savingCellsRef.current.has(key) || staleRowsRef.current.has(row.id)) return;
    savingCellsRef.current.add(key);
    setSavingCell((current) => new Set(current).add(key));
    setSavedCell((current) => { const nextSet = new Set(current); nextSet.delete(key); return nextSet; });
    setError("");
    try {
      const result = await setProductCostPrice({
        productId: row.id,
        costPrice: next,
        expectedCostPrice: committed.costPrice ?? undefined,
      });
      if (!result.ok) throw new Error(result.error);
      const acknowledge = (current: PricingRow[]) => current.map((candidate) => candidate.id === row.id
        ? { ...candidate, costPrice: next, prices: { ...candidate.prices, [costBook.id]: next } }
        : candidate);
      setCommittedRows(acknowledge);
      setRows(acknowledge);
      setSavedCell((current) => new Set(current).add(key));
      setTimeout(() => setSavedCell((current) => { const nextSet = new Set(current); nextSet.delete(key); return nextSet; }), 1500);
    } catch (cause) {
      updateCostCell(row.id, committed.costPrice);
      const message = cause instanceof Error && /^(errors|pricing\.errors)\./.test(cause.message) ? cause.message : "errors.serverError";
      setError(t(message as never));
      if (message === "pricing.errors.priceChanged") {
        staleRowsRef.current.add(row.id);
        router.refresh();
      }
    } finally {
      savingCellsRef.current.delete(key);
      setSavingCell((current) => { const nextSet = new Set(current); nextSet.delete(key); return nextSet; });
    }
  }

  const priceEditorLabels: PriceEditorLabels = {
    formulaTitle: t("pricing.formula.title"),
    belowCost: t("pricing.belowCost"),
    noData: t("dashboard.noData"),
  };

  const columns: DataTableColumn<PricingRow>[] = [
    {
      key: "product",
      label: t("orders.cols.product"),
      required: true,
      width: "280px",
      wrap: true,
      cellClassName: "whitespace-normal",
      render: (r) => (
        <div className="whitespace-normal break-words">
          <div className="font-medium">{productDisplayName(r)}</div>
          <div className="text-xs text-slate-400">{r.sku} · {r.baseUnit} <span className="text-slate-500">· Đơn vị gốc</span></div>
        </div>
      ),
    },
    ...books.map((b): DataTableColumn<PricingRow> => ({
      key: `book:${b.id}`,
      label: <PricingBookLabel book={b} />,
      required: isSystemPriceBook(b),
      defaultVisible: isSystemPriceBook(b),
      align: "right",
      width: `${priceColumnWidth(b)}px`,
      render: (r) => {
        const k = cellKey(r.id, b.id);
        return (
          <PriceBookEditor
            row={r}
            book={b}
            defaultBookId={defaultBookId}
            saving={savingCell.has(k)}
            saved={savedCell.has(k)}
            canEditCostPrice={canEditCostPrice}
            labels={priceEditorLabels}
            onOpenFormula={() => openFormula(r.id, b.id)}
            onChange={(value) => systemPriceBookType(b) === "cost" ? updateCostCell(r.id, value) : updateCell(r.id, b.id, value)}
            onCommit={(value) => systemPriceBookType(b) === "cost" ? requestSaveCostPrice(r, value) : requestSaveCell(r, b.id, value)}
            onUnitCommit={(value, unitName) => requestSaveCell(r, b.id, value, unitName)}
            showAlternateUnits={false}
          />
        );
      },
    })),
  ];

  function renderPricingUnitRows(row: PricingRow, visibleColumns: DataTableColumn<PricingRow>[]) {
    return (row.units ?? [])
      .filter((unit) => unit.unitName !== row.baseUnit)
      .map((unit) => (
        <tr key={`${row.id}:unit:${unit.id ?? unit.unitName}`} className="border-t border-border-soft hover:bg-surface-2">
          {visibleColumns.map((column) => {
            const cellClassName = typeof column.cellClassName === "function" ? column.cellClassName(row) : column.cellClassName;
            const className = cn(
              "px-3 py-3 align-middle",
              column.wrap ? "whitespace-normal break-words" : "truncate",
              column.align === "right" && "text-right tabular-nums",
              column.align === "center" && "text-center",
              cellClassName,
            );
            if (column.key === "product") {
              return <td key={column.key} className={className}>
                <div className="border-l-2 border-primary-200 py-0.5 pl-3 dark:border-primary-800">
                  <div className="font-semibold">{unit.unitName}</div>
                  <div className="text-xs text-slate-500">1 {unit.unitName} = {pricingQuantity(unit.multiplier)} {row.baseUnit}</div>
                </div>
              </td>;
            }
            const book = books.find((candidate) => column.key === `book:${candidate.id}`);
            if (!book) return <td key={column.key} className={className}>{column.render(row)}</td>;
            const key = cellKey(row.id, book.id);
            return <td key={column.key} className={className}>
              <PricingUnitEditors
                row={row}
                book={book}
                retailId={defaultBookId}
                disabled={savingCell.has(key)}
                unitName={unit.unitName}
                compact
                compactWidthClass={pricingInputWidthClass(book)}
                onCommit={(value, unitName) => requestSaveCell(row, book.id, value, unitName)}
              />
            </td>;
          })}
        </tr>
      ));
  }

  const visibleBooks = books.filter(
    (book) => isSystemPriceBook(book) || visibleColumnKeys?.has(`book:${book.id}`),
  );

  function setBookVisible(bookId: string, visible: boolean) {
    const book = books.find((item) => item.id === bookId);
    if (!book || isSystemPriceBook(book)) return;
    const key = `book:${bookId}`;
    setVisibleColumnKeys((current) => {
      const next = new Set(
        current ?? columns
          .filter((column) => column.required || column.defaultVisible !== false)
          .map((column) => column.key),
      );
      if (visible) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  return (
    <div className="rounded-card border border-border bg-surface max-lg:-mx-ios-inset max-lg:rounded-none max-lg:border-x-0">
      {/* thanh quản lý bảng giá */}
      <div className="px-4 py-3 border-b border-border flex items-center gap-2 flex-wrap max-lg:hidden">
        <div ref={bookMenuRef} className="relative">
          <button
            type="button"
            aria-haspopup="menu"
            aria-expanded={bookMenuOpen}
            onClick={() => setBookMenuOpen((open) => !open)}
            className="inline-flex min-h-11 min-w-44 items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-2"
          >
            <span>{t("pricing.booksLabel")} · {visibleBooks.length}</span>
            <ChevronDown className={cn("h-4 w-4 text-slate-400 transition-transform", bookMenuOpen && "rotate-180")} />
          </button>
          {bookMenuOpen && (
            <div
              role="menu"
              className="absolute left-0 top-full z-50 mt-1 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-surface p-1.5 shadow-e2"
            >
              {books.map((b) => {
                const required = isSystemPriceBook(b);
                const visible = required || !!visibleColumnKeys?.has(`book:${b.id}`);
                return (
                  <div key={b.id} className="group flex min-h-11 items-center gap-2 rounded-lg px-2 hover:bg-surface-2">
                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={visible}
                      aria-disabled={required}
                      disabled={required}
                      aria-label={t("pricing.bookVisibility", { name: b.name })}
                      title={t("pricing.bookVisibility", { name: b.name })}
                      onClick={() => setBookVisible(b.id, !visible)}
                      className={cn(
                        "grid h-5 w-5 shrink-0 place-items-center rounded border transition-colors",
                        visible
                          ? "border-primary-600 bg-primary-600 text-white"
                          : "border-slate-300 bg-surface text-transparent hover:border-primary-400",
                        required && "cursor-not-allowed opacity-70",
                        "min-h-11 lg:min-h-0 min-w-11 lg:min-w-0",
                      )}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {editing?.id === b.id ? (
                      <input
                        autoFocus
                        value={editing.name}
                        onChange={(e) => setEditing({ id: b.id, name: e.target.value })}
                        onBlur={() => rename(b.id, editing.name)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") rename(b.id, editing.name);
                          if (e.key === "Escape") { e.preventDefault(); setEditing(null); }
                        }}
                        className="min-h-9 min-w-0 flex-1 rounded border border-primary-400 bg-surface px-2 text-sm min-h-11 lg:min-h-0 min-w-11 lg:min-w-0"
                      />
                    ) : (
                      <>
                        <button
                          type="button"
                          role="menuitemcheckbox"
                          aria-checked={visible}
                          aria-disabled={required}
                          disabled={required}
                          onClick={() => setBookVisible(b.id, !visible)}
                          className={cn(
                            "min-w-0 flex-1 truncate text-left text-sm",
                            required && "cursor-default font-semibold",
                            "min-h-11 lg:min-h-0 min-w-11 lg:min-w-0",
                          )}
                        >
                          {b.name}
                        </button>
                        {!isSystemPriceBook(b) && <button
                          type="button"
                          onClick={() => setEditing({ id: b.id, name: b.name })}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-surface hover:text-primary-600 min-h-11 lg:min-h-0 min-w-11 lg:min-w-0"
                          title={t("common.edit")}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>}
                        {!isSystemPriceBook(b) && (
                          <button
                            type="button"
                            onClick={() => {
                              setBookMenuOpen(false);
                              setDeleteCandidate(b);
                            }}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-surface hover:text-red-500 min-h-11 lg:min-h-0 min-w-11 lg:min-w-0"
                            title={t("common.delete")}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {creating ? (
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onBlur={addBook}
            onKeyDown={(e) => { if (e.key === "Enter") addBook(); if (e.key === "Escape") { e.preventDefault(); setCreating(false); setNewName(""); } }}
            placeholder={t("pricing.newBookPlaceholder")}
            className="min-h-11 w-36 rounded-lg border border-primary-400 bg-surface px-2 text-sm"
          />
        ) : (
          <button onClick={() => setCreating(true)} className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-dashed border-border px-2.5 text-sm text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-950/40 min-w-11">
            <Plus className="w-3.5 h-3.5" /> {t("pricing.addBook")}
          </button>
        )}
        {error && <span className="text-xs text-er ml-auto">{error}</span>}
      </div>

      {mobileBook && <PricingMobileToolbar
        book={mobileBook}
        canAdjust={!isPriceBookReadOnly(mobileBook) && rows.length > 0}
        onPick={() => setBookPickerOpen(true)}
        onBulkAdjust={openMobileBulkAdjust}
      />}
      {error && <p role="alert" className="px-ios-inset pb-2 text-[15px] text-ios-red lg:hidden">{error}</p>}
      <DataTableShell
        tableId="inventory.pricing"
        rows={rows}
        columns={columns}
        embedded
        renderFollowingRows={renderPricingUnitRows}
        visibleColumnKeys={visibleColumnKeys}
        onColumnVisibilityChange={setVisibleColumnKeys}
        getRowId={(row) => row.id}
        minWidth={`${Math.max(640, 280 + visibleBooks.reduce((sum, book) => sum + priceColumnWidth(book), 0))}px`}
        maxHeight="calc(100dvh - 340px)"
        fillHeight
        resetScrollKey={resetScrollKey}
        renderMobileRow={({ row }) => mobileBook ? (
          <PricingMobileSummaryRow
            row={row}
            book={mobileBook}
            defaultBookId={defaultBookId}
            showCost={canViewPurchasePrices}
            editable={mobileBookEditable(mobileBook)}
            onOpen={() => setEditingRowId(row.id)}
          />
        ) : null}
      />
      {mobileBook && <PricingBookPickerSheet
        open={bookPickerOpen}
        onClose={() => setBookPickerOpen(false)}
        books={books}
        selectedId={mobileBook.id}
        onSelect={setMobileBookId}
        onAdd={addMobileBook}
      />}
      {(() => {
        const row = editingRowId ? rows.find((candidate) => candidate.id === editingRowId) : undefined;
        if (!row || !mobileBook) return null;
        const key = cellKey(row.id, mobileBook.id);
        const costBook = systemPriceBookType(mobileBook) === "cost";
        return (
          <MobileActionSheet open onClose={() => setEditingRowId(null)} title={productDisplayName(row)}>
            <div className="space-y-ios-section">
              <section className="rounded-[14px] bg-surface p-4">
                <div className="text-[13px] font-semibold uppercase tracking-wide text-ios-label-secondary">{mobileBook.name}</div>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <span className="text-[17px]">{row.baseUnit}</span>
                  <span className="text-[13px] text-ios-label-secondary">{row.sku}</span>
                </div>
                <div className="mt-2">
                  <PriceBookEditor
                    row={row}
                    book={mobileBook}
                    defaultBookId={defaultBookId}
                    saving={savingCell.has(key)}
                    saved={savedCell.has(key)}
                    canEditCostPrice={canEditCostPrice}
                    mobile
                    labels={priceEditorLabels}
                    showAlternateUnits={false}
                    onOpenFormula={() => { setEditingRowId(null); openFormula(row.id, mobileBook.id); }}
                    onChange={(value) => costBook ? updateCostCell(row.id, value) : updateCell(row.id, mobileBook.id, value)}
                    onCommit={(value) => costBook ? requestSaveCostPrice(row, value) : requestSaveCell(row, mobileBook.id, value)}
                  />
                </div>
                {!costBook && <PricingUnitEditors
                  row={row}
                  book={mobileBook}
                  retailId={defaultBookId}
                  disabled={savingCell.has(key)}
                  mobile
                  onCommit={(value, unitName) => requestSaveCell(row, mobileBook.id, value, unitName)}
                />}
              </section>
              {canViewPurchasePrices && !costBook && row.costPrice != null && (
                <p className="px-1 text-[13px] text-ios-label-secondary">{t("pricing.mobile.costPrice")} {pricingMoneyLabel(row.costPrice)}</p>
              )}
              {error && <p role="alert" className="px-1 text-[15px] text-ios-red">{error}</p>}
            </div>
          </MobileActionSheet>
        );
      })()}
      {pendingPriceEdit && <UnitPriceConfirmation name={productDisplayName(pendingPriceEdit.row)} before={pendingPriceEdit.before}
        draft={pendingPriceEdit.draft} books={pendingPriceEdit.books}
        resolveChoice={(mode, source) => resolvePricingPriceEdit(pendingPriceEdit, mode, source).draft}
        onCancel={cancelPriceEdit} onConfirm={confirmPriceEdit} />}
      {deleteCandidate && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-3 sm:p-6"
          onMouseDown={() => !deletingBook && setDeleteCandidate(null)}
        >
          <div ref={deleteDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-price-book-title"
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 text-left shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div id="delete-price-book-title" className="font-semibold">{t("pricing.deleteBook.title")}</div>
                <p className="mt-1 text-sm text-slate-500">{t("pricing.deleteBook.description", { name: deleteCandidate.name })}</p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteCandidate(null)}
                disabled={deletingBook}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-surface-2 hover:text-slate-700 disabled:opacity-50 lg:h-8 lg:w-8"
                aria-label={t("common.close")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteCandidate(null)} disabled={deletingBook} className="min-h-11 rounded-lg border border-border px-3 text-sm disabled:opacity-50 min-w-11 lg:min-w-0">{t("common.cancel")}</button>
              <button type="button" onClick={confirmRemoveBook} disabled={deletingBook} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50 min-w-11 lg:min-w-0">
                {deletingBook && <Loader2 className="h-4 w-4 animate-spin" />} {t("pricing.deleteBook.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
      {formulaRow && formulaBook && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-3 sm:p-6"
          onMouseDown={() => setFormula(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-surface p-5 text-left shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold">{t("pricing.formula.title")}</div>
                <div className="mt-1 truncate text-sm text-slate-500">{productDisplayName(formulaRow)} · {formulaBook.name}</div>
              </div>
              <button
                type="button"
                onClick={() => setFormula(null)}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-surface-2 hover:text-slate-700 lg:h-8 lg:w-8"
                aria-label={t("common.close")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 text-sm">
              {t("pricing.formula.newPrice")} <span className="font-bold text-primary-600">[{computeNew(formulaRow, formulaBook.id) == null ? priceEditorLabels.noData : pricingMoneyLabel(computeNew(formulaRow, formulaBook.id))}] / {formulaRow.baseUnit}</span>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-1.5 text-sm">
              <span className="text-slate-500">{t("pricing.formula.newPrice")} =</span>
              <Select
                value={fBase}
                onChange={(e) => setFBase(e.target.value as PriceFormulaBase)}
                size="sm"
                menuMinWidth={240}
                wrapLabel
                options={[
                  { value: "current", label: t("pricing.formula.baseCurrent") },
                  ...(listBookId ? [{ value: "list", label: books.find((book) => book.id === listBookId)!.name }] : []),
                  ...(canViewPurchasePrices ? [
                    { value: "cost", label: t("pricing.formula.baseCost") },
                    { value: "lastPurchase", label: books.find((book) => book.systemType === "purchase")?.name ?? "Giá nhập cuối" },
                  ] : []),
                ]}
              />
              <button type="button" onClick={() => setFOp("+")} className={cn("grid h-11 w-11 place-items-center rounded-full border text-sm lg:h-7 lg:w-7", fOp === "+" ? "border-primary-600 bg-primary-600 text-white" : "border-border")}>+</button>
              <button type="button" onClick={() => setFOp("-")} className={cn("grid h-11 w-11 place-items-center rounded-full border text-sm lg:h-7 lg:w-7", fOp === "-" ? "border-primary-600 bg-primary-600 text-white" : "border-border")}>−</button>
              <MoneyInput min={0} decimals={2} value={fAmount} onChange={(value) => setFAmount(value ?? 0)} aria-label="Mức điều chỉnh" className="min-h-11 w-24 rounded-md border border-border px-2 text-right text-sm" />
              <div className="inline-flex overflow-hidden rounded-md border border-border text-xs">
                <button type="button" onClick={() => setFUnit("vnd")} className={cn("min-h-11 min-w-11 px-2 lg:min-h-0 lg:min-w-0 lg:py-1.5", fUnit === "vnd" ? "bg-primary-600 text-white" : "")}>VND</button>
                <button type="button" onClick={() => setFUnit("pct")} className={cn("min-h-11 min-w-11 px-2 lg:min-h-0 lg:min-w-0 lg:py-1.5", fUnit === "pct" ? "bg-primary-600 text-white" : "")}>%</button>
              </div>
            </div>
            <label className="mt-4 flex min-h-11 min-w-11 items-start gap-2 text-sm lg:min-h-0 lg:min-w-0">
              <Checkbox checked={fAll} onChange={(e) => setFAll(e.target.checked)} className="mt-0.5" />
              <span>Áp dụng cho kết quả lọc trên mọi trang (tối đa {total} sản phẩm) trong <b>{formulaBook.name}</b></span>
            </label>
            {fAll && <>
              <p className="mt-1 text-xs text-slate-500">Chỉ hàng đang bán có giá nền được cập nhật. Số thực tế có thể ít hơn tổng kết quả lọc.</p>
              {formulaBook.isDefault && <fieldset className="mt-3 space-y-2 rounded-lg border border-border p-3 text-sm">
                <legend className="px-1 font-semibold">Giá theo đơn vị</legend>
                <label className="flex min-h-11 items-center gap-2"><input type="radio" name="bulk-unit-mode" checked={fMode === "keep"} onChange={() => setFMode("keep")} className="accent-teal-700" />Giữ giá riêng</label>
                <label className="flex min-h-11 items-center gap-2"><input type="radio" name="bulk-unit-mode" checked={fMode === "sync"} onChange={() => setFMode("sync")} className="accent-teal-700" />Đồng bộ theo tỷ lệ (xóa giá riêng)</label>
              </fieldset>}
            </>}
            {error && <p role="alert" className="mt-3 text-sm text-er">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setFormula(null)} className="min-h-11 rounded-lg border border-border px-3 text-sm min-w-11">{t("common.cancel")}</button>
              <button type="button" onClick={() => applyFormula(formulaRow, formulaBook.id)} disabled={applying || (!fAll && computeNew(formulaRow, formulaBook.id) == null)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white disabled:opacity-50 min-w-11">
                {applying && <Loader2 className="h-4 w-4 animate-spin" />} {t("common.done")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
