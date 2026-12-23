"use client";

import { ChevronDown, Info, Loader2, Trash2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { toLocalDateTimeValue } from "@/components/document-time-field";
import { MobileFormHeader } from "@/components/mobile-form-header";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput } from "@/components/ui/date-input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { createPriceBook, getPriceBookFormOptions, updatePriceBook } from "@/lib/actions/price-books";
import type { PriceBookFormOptions } from "@/lib/actions/price-books";
import { PRICE_BOOK_CUSTOMER_TYPES } from "@/lib/pricing/price-book-rules";
import { formulaPrice, PRICE_ROUNDING_STEPS, type PriceFormulaOperator, type PriceFormulaUnit } from "@/lib/pricing/price-formula";
import { systemPriceBookType } from "@/lib/pricing/system-price-books";
import type { PriceBookInput } from "@/lib/schemas/price-book";
import { settleAction } from "@/lib/settle-action";
import { cn } from "@/lib/utils";
import type { PricingBook } from "./pricing-table";
import { pricingMoneyLabel } from "./pricing-unit-editors";

type Draft = {
  name: string;
  isActive: boolean;
  /** Local "YYYY-MM-DDTHH:mm"; empty = no limit. */
  from: string;
  to: string;
  baseBookId: string;
  op: PriceFormulaOperator;
  amount: number;
  unit: PriceFormulaUnit;
  round: boolean;
  roundTo: number;
  outside: "allow" | "block";
  warn: boolean;
  limitCustomers: boolean;
  customerTypes: string[];
  limitStaff: boolean;
  userIds: string[];
  clearManual: boolean;
};

const localTime = (iso: string | null | undefined) => iso ? toLocalDateTimeValue(new Date(iso)) : "";

function newBookDraft(): Draft {
  const now = new Date();
  const nextYear = new Date(now);
  nextYear.setFullYear(now.getFullYear() + 1);
  return {
    name: "", isActive: true, from: toLocalDateTimeValue(now), to: toLocalDateTimeValue(nextYear),
    baseBookId: "", op: "+", amount: 0, unit: "vnd", round: false, roundTo: 1000,
    outside: "allow", warn: false, limitCustomers: false, customerTypes: [], limitStaff: false, userIds: [], clearManual: false,
  };
}

function bookDraft(book: PricingBook): Draft {
  const formula = book.formula;
  return {
    name: book.name, isActive: book.isActive !== false, from: localTime(book.validFrom), to: localTime(book.validTo),
    baseBookId: formula?.baseBookId ?? "", op: formula?.op ?? "+", amount: formula?.amount ?? 0, unit: formula?.unit ?? "vnd",
    round: formula?.roundTo != null, roundTo: formula?.roundTo ?? 1000,
    outside: book.missingItemPolicy === "block" ? "block" : "allow", warn: book.missingItemPolicy === "warn",
    limitCustomers: !!book.customerTypes?.length, customerTypes: book.customerTypes ?? [],
    limitStaff: !!book.userIds?.length, userIds: book.userIds ?? [], clearManual: false,
  };
}

const isoTime = (value: string, saved: string | null | undefined) =>
  !value ? null : value === localTime(saved) ? saved! : new Date(value).toISOString();

function toInput(draft: Draft, book: PricingBook | null): PriceBookInput {
  return {
    name: draft.name.trim(),
    isActive: draft.isActive,
    validFrom: isoTime(draft.from, book?.validFrom),
    validTo: isoTime(draft.to, book?.validTo),
    formula: draft.baseBookId
      ? { baseBookId: draft.baseBookId, op: draft.op, amount: draft.amount, unit: draft.unit, roundTo: draft.round ? draft.roundTo : null }
      : null,
    missingItemPolicy: draft.outside === "block" ? "block" : draft.warn ? "warn" : "allow",
    customerTypes: draft.limitCustomers ? draft.customerTypes as PriceBookInput["customerTypes"] : null,
    userIds: draft.limitStaff ? draft.userIds : null,
    clearManualPrices: !!draft.baseBookId && draft.clearManual,
  };
}

/** One collapsible group of the form; a white card on phones. */
function FormSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  const id = useId();
  return (
    <section className="rounded-[14px] bg-surface lg:rounded-xl lg:border lg:border-border">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-11 w-full items-center gap-3 px-4 py-3 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-semibold lg:text-sm">{title}</span>
          {hint && <span className="mt-0.5 block text-[13px] text-ios-label-secondary lg:text-xs lg:text-slate-500">{hint}</span>}
        </span>
        <ChevronDown className={cn("size-4 shrink-0 text-slate-400 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && <div id={id} className="space-y-4 border-t border-border-soft px-4 py-4">{children}</div>}
    </section>
  );
}

const fieldLabel = "mb-1.5 block text-[13px] text-ios-label-secondary lg:text-xs lg:font-medium lg:text-slate-500";
const fieldBox = "min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-[17px] lg:text-sm";
const noteText = "text-[13px] text-ios-label-secondary lg:text-xs lg:text-slate-500";

function DateLimit({ label, value, onChange, placeholder, clearLabel }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; clearLabel: string }) {
  const [, year, month, day, time] = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(value) ?? [];
  return (
    <div className="min-w-0">
      <span className={fieldLabel}>{label}</span>
      <div className="relative">
        <DateInput type="datetime-local" value={value} displayValue={year && `${day}/${month}/${year} ${time}`} placeholder={placeholder} aria-label={label} wideTrailingInset={!!value}
          onChange={(event) => onChange(event.target.value)} className={fieldBox} />
        {value && (
          <button type="button" onClick={() => onChange("")} aria-label={`${clearLabel}: ${label}`} title={clearLabel}
            className="absolute inset-y-0 right-11 grid w-9 place-items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            <X className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function RadioRow({ name, checked, onSelect, children }: { name: string; checked: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-[17px] leading-snug lg:min-h-8 lg:text-sm">
      <input type="radio" name={name} checked={checked} onChange={onSelect} className="size-4 shrink-0 accent-primary-600" />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

function CheckRow({ checked, onChange, children }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1 text-[17px] leading-snug lg:min-h-8 lg:text-sm">
      <Checkbox checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="min-w-0">{children}</span>
    </label>
  );
}

/** Two joined buttons for a short either/or choice. */
function Segmented<T extends string>({ label, value, options, onChange, disabled, className }: {
  label: string; value: T; options: { value: T; label: string; name?: string }[]; onChange: (value: T) => void; disabled?: boolean; className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex shrink-0 overflow-hidden rounded-lg border border-border", disabled && "opacity-50", className)}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} aria-label={option.name} disabled={disabled} onClick={() => onChange(option.value)}
          className={cn("min-h-11 min-w-11 flex-auto whitespace-nowrap px-3 text-[15px] font-medium lg:min-h-10 lg:text-sm", value === option.value ? "bg-primary-600 text-white" : "hover:bg-surface-2")}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Create or edit a price book: name, validity, automatic formula, the rule for
 * products outside the book, and who can use it. A dialog on desktop, a full
 * screen on phones (iOS NativePriceBookFormView).
 */
export function PriceBookForm({ books, book, onClose, onSaved, onDelete }: {
  books: PricingBook[];
  /** null creates a new book. */
  book: PricingBook | null;
  onClose: () => void;
  onSaved: (bookId: string, created: boolean) => void;
  onDelete?: (book: PricingBook) => void;
}) {
  const t = useTranslations();
  const f = useTranslations("pricing.form");
  const id = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(() => book ? bookDraft(book) : newBookDraft());
  const [tab, setTab] = useState<"info" | "scope">("info");
  const [options, setOptions] = useState<PriceBookFormOptions | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<Draft>) => { setError(""); setDraft((current) => ({ ...current, ...patch })); };
  useModalLayer({ onEscape: () => { if (!saving) onClose(); }, lockScroll: true, elementRef: dialogRef });

  useEffect(() => {
    let current = true;
    void settleAction(getPriceBookFormOptions()).then((result) => {
      if (!current) return;
      if (result.ok) setOptions(result.data);
      else setError(t("pricing.form.loadFailed"));
    });
    return () => { current = false; };
  }, [t]);

  const usedAsBase = !!book && books.some((candidate) => candidate.formula?.baseBookId === book.id);
  const baseBooks = books.filter((candidate) => candidate.id !== book?.id && !candidate.formula);
  const baseBook = baseBooks.find((candidate) => candidate.id === draft.baseBookId);
  const baseType = baseBook ? systemPriceBookType(baseBook) : null;
  const manualCount = book ? options?.manualPriceCounts[book.id] ?? 0 : 0;
  const example = 125_430;
  const examplePrice = formulaPrice(example, draft.op, draft.amount, draft.unit, draft.round ? draft.roundTo : null) ?? 0;

  async function save() {
    if (saving) return;
    const fail = (message: string, where: "info" | "scope" = "info") => { setTab(where); setError(message); };
    if (!draft.name.trim()) return fail(t("pricing.errors.nameRequired"));
    if (draft.from && draft.to && draft.to <= draft.from) return fail(t("pricing.errors.validityInvalid"));
    if (draft.baseBookId && draft.unit === "pct" && draft.op === "-" && draft.amount > 100) return fail(t("pricing.errors.percentInvalid"));
    if ((draft.limitCustomers && !draft.customerTypes.length) || (draft.limitStaff && !draft.userIds.length)) return fail(f("pickOne"), "scope");
    setSaving(true);
    setError("");
    const input = toInput(draft, book);
    if (book) {
      const result = await settleAction(updatePriceBook(book.id, input));
      setSaving(false);
      if (!result.ok) return fail(t(result.error as never));
      onSaved(book.id, false);
    } else {
      const result = await settleAction(createPriceBook(input));
      setSaving(false);
      if (!result.ok) return fail(t(result.error as never));
      onSaved(result.data.id, true);
    }
  }

  const title = f(book ? "editTitle" : "createTitle");
  const tabs = [{ id: "info" as const, label: f("tabInfo") }, { id: "scope" as const, label: f("tabScope") }];

  return (
    <div className="fixed inset-0 z-[130] flex items-end justify-center bg-black/40 lg:items-center lg:p-4" role="presentation">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={title}
        className="flex h-dvh w-full flex-col bg-canvas text-left lg:h-[min(92dvh,820px)] lg:max-w-3xl lg:overflow-hidden lg:rounded-card lg:border lg:border-border lg:bg-surface lg:shadow-e2">
        <MobileFormHeader title={title} onCancel={onClose} submitLabel={f("save")} onSubmit={() => void save()} submitting={saving} />
        <div className="flex shrink-0 items-center justify-between gap-3 px-6 pt-4 max-lg:hidden">
          <h2 className="text-base font-semibold">{title}</h2>
          <Button type="button" variant="ghost" size="iconSm" onClick={onClose} disabled={saving} aria-label={t("common.close")}><X className="h-4 w-4" /></Button>
        </div>
        <div role="tablist" className="flex shrink-0 gap-1 border-b border-border px-ios-inset lg:px-6">
          {tabs.map((item) => (
            <button key={item.id} type="button" role="tab" id={`${id}-${item.id}`} aria-selected={tab === item.id} aria-controls={`${id}-panel`} onClick={() => setTab(item.id)}
              className={cn("-mb-px min-h-11 border-b-2 px-3 text-[15px] font-semibold max-lg:flex-1 lg:text-sm",
                tab === item.id ? "border-primary-600 text-primary-700 dark:text-primary-300" : "border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200")}>
              {item.label}
            </button>
          ))}
        </div>

        <div key={tab} id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab}`}
          className="min-h-0 flex-1 space-y-ios-section overflow-y-auto overscroll-contain px-ios-inset py-ios-section max-lg:pb-[calc(2rem+env(safe-area-inset-bottom))] lg:space-y-4 lg:px-6 lg:py-4">
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[15px] text-er dark:bg-red-950/30 lg:text-sm">{error}</p>}
          {tab === "info" ? <>
            <div className="max-lg:rounded-[14px] max-lg:bg-surface max-lg:p-4">
              <label htmlFor={`${id}-name`} className={fieldLabel}>{f("name")}</label>
              <input id={`${id}-name`} value={draft.name} maxLength={120} onChange={(event) => set({ name: event.target.value })} placeholder={f("namePlaceholder")} className={fieldBox} />
            </div>

            <FormSection title={f("validity")} hint={f("validityHint")}>
              <div className="grid gap-4 lg:grid-cols-2">
                <DateLimit label={f("from")} value={draft.from} onChange={(from) => set({ from })} placeholder={f("noStart")} clearLabel={f("clearDate")} />
                <DateLimit label={f("to")} value={draft.to} onChange={(to) => set({ to })} placeholder={f("noEnd")} clearLabel={f("clearDate")} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-start">
                <span className="text-[17px] lg:text-sm">{f("status")}</span>
                <Segmented label={f("status")} value={draft.isActive ? "on" : "off"} onChange={(value) => set({ isActive: value === "on" })}
                  options={[{ value: "on", label: f("statusOn") }, { value: "off", label: f("statusOff") }]} />
              </div>
            </FormSection>

            <FormSection title={f("formula")} hint={f("formulaHint")}>
              {usedAsBase ? <p className={noteText}>{t("pricing.errors.formulaBaseInUse")}</p> : <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[17px] max-lg:w-full lg:text-sm">{f("newPrice")} =</span>
                  <Select aria-label={f("base")} value={draft.baseBookId} rootClassName="min-w-0 max-lg:w-full lg:w-64" className="min-h-11 lg:min-h-10"
                    onValueChange={(baseBookId) => set({ baseBookId })} placeholder={f("basePlaceholder")}
                    options={[{ value: "", label: f("noBase") }, ...baseBooks.map((candidate) => ({ value: candidate.id, label: candidate.name }))]} />
                  <Segmented label={f("amount")} value={draft.op} disabled={!draft.baseBookId} onChange={(op) => set({ op })}
                    options={[{ value: "+", label: "+", name: f("increase") }, { value: "-", label: "−", name: f("decrease") }]} />
                  <MoneyInput value={draft.amount} decimals={2} disabled={!draft.baseBookId} onChange={(amount) => set({ amount: amount ?? 0 })} aria-label={f("amount")}
                    className={cn(fieldBox, "w-auto min-w-0 flex-1 text-right tabular-nums disabled:opacity-50 lg:min-h-10 lg:max-w-40")} />
                  <Segmented label={f("amount")} value={draft.unit} disabled={!draft.baseBookId} onChange={(unit) => set({ unit })}
                    options={[{ value: "vnd", label: "VND" }, { value: "pct", label: "%" }]} />
                </div>
                {draft.baseBookId && <>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <CheckRow checked={draft.round} onChange={(round) => set({ round })}>{f("round")}</CheckRow>
                    <Select aria-label={f("roundStep")} value={String(draft.roundTo)} disabled={!draft.round} rootClassName="w-44" className="min-h-11 lg:min-h-10"
                      onValueChange={(value) => set({ roundTo: Number(value), round: true })}
                      options={PRICE_ROUNDING_STEPS.map((step) => ({ value: String(step), label: f(`roundSteps.${step}`) }))} />
                  </div>
                  <div className={cn(noteText, "space-y-1")}>
                    <p className="font-medium text-foreground">{f("example", { base: pricingMoneyLabel(example), price: pricingMoneyLabel(examplePrice) })}</p>
                    <p>{f("formulaNote")}</p>
                    {draft.round && <p>{f("roundInfo")}</p>}
                    {(baseType === "cost" || baseType === "purchase") && <p className="flex gap-1.5 text-warn"><Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />{f("costNote", { base: baseBook!.name })}</p>}
                  </div>
                  {manualCount > 0 && <CheckRow checked={draft.clearManual} onChange={(clearManual) => set({ clearManual })}>{f("clearManual", { n: manualCount })}</CheckRow>}
                </>}
              </>}
            </FormSection>

            <FormSection title={f("sale")} hint={f("saleHint")}>
              <div className="space-y-1">
                <RadioRow name={`${id}-outside`} checked={draft.outside === "allow"} onSelect={() => set({ outside: "allow" })}>{f("allow")}</RadioRow>
                {draft.outside === "allow" && <div className="pl-7">
                  <CheckRow checked={draft.warn} onChange={(warn) => set({ warn })}>{f("warn")}</CheckRow>
                </div>}
                <RadioRow name={`${id}-outside`} checked={draft.outside === "block"} onSelect={() => set({ outside: "block" })}>{f("block")}</RadioRow>
              </div>
              <p className={noteText}>{f("blockInfo")} {draft.outside === "allow" && f("allowInfo")}</p>
            </FormSection>
          </> : <>
            <FormSection title={f("customers")} hint={f("customersInfo")}>
              <div className="space-y-1">
                <RadioRow name={`${id}-customers`} checked={!draft.limitCustomers} onSelect={() => set({ limitCustomers: false })}>{f("allCustomers")}</RadioRow>
                <RadioRow name={`${id}-customers`} checked={draft.limitCustomers} onSelect={() => set({ limitCustomers: true })}>{f("someCustomers")}</RadioRow>
                {draft.limitCustomers && <div className="pl-7">
                  {PRICE_BOOK_CUSTOMER_TYPES.map((type) => (
                    <CheckRow key={type} checked={draft.customerTypes.includes(type)}
                      onChange={(on) => set({ customerTypes: on ? [...draft.customerTypes, type] : draft.customerTypes.filter((value) => value !== type) })}>
                      {t(`customers.types.${type}`)}
                    </CheckRow>
                  ))}
                </div>}
              </div>
            </FormSection>
            <FormSection title={f("staff")} hint={f("staffInfo")}>
              <div className="space-y-1">
                <RadioRow name={`${id}-staff`} checked={!draft.limitStaff} onSelect={() => set({ limitStaff: false })}>{f("allStaff")}</RadioRow>
                <RadioRow name={`${id}-staff`} checked={draft.limitStaff} onSelect={() => set({ limitStaff: true })}>{f("someStaff")}</RadioRow>
                {draft.limitStaff && <div className="pl-7">
                  {options == null ? <Loader2 className="my-3 size-4 animate-spin text-slate-400" aria-label={t("common.loading")} />
                    : options.staff.length === 0 ? <p className={noteText}>{f("noStaff")}</p>
                      : options.staff.map((person) => (
                        <CheckRow key={person.id} checked={draft.userIds.includes(person.id)}
                          onChange={(on) => set({ userIds: on ? [...draft.userIds, person.id] : draft.userIds.filter((value) => value !== person.id) })}>
                          {person.fullName}
                        </CheckRow>
                      ))}
                </div>}
              </div>
            </FormSection>
          </>}
          {book && onDelete && (
            <button type="button" onClick={() => onDelete(book)} disabled={saving} className="min-h-12 w-full rounded-[14px] bg-surface text-[17px] text-ios-red active:bg-black/[0.05] lg:hidden">
              {t("pricing.deleteBook.confirm")}
            </button>
          )}
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-border-soft px-6 py-4 max-lg:hidden">
          {book && onDelete && (
            <Button type="button" variant="ghost" className="mr-auto text-er" onClick={() => onDelete(book)} disabled={saving}>
              <Trash2 className="h-4 w-4" /> {f("delete")}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>{f("skip")}</Button>
          <Button type="button" onClick={() => void save()} loading={saving}>{f("save")}</Button>
        </div>
      </div>
    </div>
  );
}
