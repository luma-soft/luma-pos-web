"use client";

import { DocumentTimeField, documentTimePayload } from "@/components/document-time-field";
import { useState, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { settleAction } from "@/lib/settle-action";
import { createCashTx } from "@/lib/actions/cashbook";
import { createPortal } from "react-dom";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { useHideMobileTabBar } from "@/components/mobile-tabbar-visibility";
import { MobileFormHeader } from "@/components/mobile-form-header";
import { MobileGroupedSection } from "@/components/mobile-pushed-screen";
import { LumaWebPicker } from "@/app/(app)/sales/tabs/filter-drawer-shared";
import { transferAccountOption, type TransferAccountOption } from "@/components/use-transfer-accounts";
import { cn } from "@/lib/utils";
import { CashbookFormDialog, FormField, FormHint, moneyFieldClassName, preferredAccountId } from "./fund-dialogs";
import { useModalLayer } from "@/components/ui/use-modal-layer";

type Category = "expense" | "other" | "debt_collect" | "supplier_payment";

/** Categories that make sense for money coming in and going out, the usual one first. */
const CATEGORIES: Record<"in" | "out", Category[]> = {
  in: ["other", "debt_collect"],
  out: ["expense", "supplier_payment", "other"],
};

/** A receipt or payment voucher typed by hand. */
export function CashTxForm({ initialType, initialFund = "cash", initialAccountId, bankAccounts, onClose, onSaved }: {
  initialType: "in" | "out";
  initialFund?: "cash" | "bank";
  initialAccountId?: string;
  /** Enabled accounts a bank voucher can go through, default first. */
  bankAccounts: TransferAccountOption[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations();
  const [type, setType] = useState(initialType);
  const [fund, setFund] = useState(initialFund);
  const [bankAccountId, setBankAccountId] = useState(() => preferredAccountId(bankAccounts, initialAccountId));
  const accountOptions = bankAccounts.map(transferAccountOption);
  const [amount, setAmount] = useState(0);
  const [category, setCategory] = useState<Category>(CATEGORIES[initialType][0]);
  const [counterparty, setCounterparty] = useState("");
  const [note, setNote] = useState("");
  const [occurredAt, setOccurredAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const phone = usePhoneLayout();
  const complete = amount > 0 && note.trim() !== "";
  const debtHint = category === "debt_collect" ? t("cashbook.form.debtHintIn") : category === "supplier_payment" ? t("cashbook.form.debtHintOut") : null;

  function chooseType(next: "in" | "out") {
    setType(next);
    if (!CATEGORIES[next].includes(category)) setCategory(CATEGORIES[next][0]);
  }

  async function save() {
    const res = await settleAction(createCashTx({ type, fund, bankAccountId: fund === "bank" ? bankAccountId || null : null, amount, category, counterparty, note, occurredAt: documentTimePayload(occurredAt) }));
    if (!res.ok) return res.error;
    onSaved();
    return null;
  }

  async function submitPhone() {
    if (!complete || busy) return;
    setBusy(true);
    setError("");
    const errorKey = await save();
    setBusy(false);
    if (errorKey) setError(t(errorKey as never));
  }

  if (phone) {
    const segmented = <V extends string>(value: V, options: Array<[V, string]>, onChange: (v: V) => void) => (
      <div className="grid grid-cols-2 rounded-full bg-ios-accent/10 p-1">
        {options.map(([key, label]) => (
          <button key={key} type="button" onClick={() => onChange(key)} data-button-radius="pill"
            className={cn("min-h-9 rounded-full text-[15px]", value === key ? "bg-ios-accent font-semibold text-white" : "text-ios-label")}>{label}</button>
        ))}
      </div>
    );
    return (
      createPortal(
          <PhoneSheet onClose={onClose}>
            <MobileFormHeader title={t("mobile.finance.createEntry")} onCancel={onClose} submitLabel={t("common.save")} onSubmit={() => void submitPhone()} submitting={busy} />
            <div className="space-y-ios-section px-ios-inset pb-10 pt-2">
              <MobileGroupedSection>
                <div className="space-y-3 px-4 py-3">
                  {segmented(type, [["in", t("mobile.finance.in")], ["out", t("mobile.finance.out")]], chooseType)}
                  {segmented(fund, [["cash", t("mobile.finance.cash")], ["bank", t("mobile.finance.bank")]], setFund)}
                </div>
                {fund === "bank" && accountOptions.length > 0 && (
                  <LumaWebPicker name="bankAccountId" ariaLabel={t("cashbook.account")} rowLabel={t("cashbook.account")} value={bankAccountId}
                    options={accountOptions} onChange={setBankAccountId} />
                )}
                <LumaWebPicker name="category" ariaLabel={t("mobile.finance.category")} rowLabel={t("mobile.finance.category")} value={category}
                  options={CATEGORIES[type].map((key) => ({ value: key, label: t(`mobile.finance.cat.${key}`) }))}
                  onChange={(value) => setCategory(value as Category)} />
              </MobileGroupedSection>
              {debtHint && <p className="px-4 text-[13px] text-ios-label-secondary">{debtHint}</p>}
              <MobileGroupedSection title={t("mobile.finance.entryDetails")}>
                <label className="flex min-h-11 items-center gap-3 px-4 py-1.5 text-[17px]">
                  <span className="shrink-0">{t("mobile.finance.amount")}</span>
                  <MoneyInput value={amount || ""} onChange={(v) => setAmount(v ?? 0)} placeholder="0" className="min-w-0 flex-1 border-0 bg-transparent px-0 text-right text-[17px] shadow-none focus:ring-0" />
                </label>
                <label className="block px-4 py-2">
                  <span className="block text-[13px] text-ios-label-secondary">{type === "in" ? t("mobile.finance.payer") : t("mobile.finance.recipient")}</span>
                  <input value={counterparty} onChange={(e) => setCounterparty(e.target.value)} className="mt-1 w-full bg-transparent text-[17px] outline-none" />
                </label>
                <label className="block px-4 py-2">
                  <span className="block text-[13px] text-ios-label-secondary">{t("mobile.finance.note")}</span>
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-1 w-full resize-none bg-transparent text-[17px] outline-none" />
                </label>
                <DocumentTimeField className="px-4 py-2" label={t("documentTime.cash")} value={occurredAt} onChange={setOccurredAt} />
              </MobileGroupedSection>
              {error && <p className="px-4 text-[13px] text-ios-red">{error}</p>}
            </div>
          </PhoneSheet>,
        document.body,
      )
    );
  }

  return (
    <CashbookFormDialog title={t(type === "in" ? "cashbook.form.titleIn" : "cashbook.form.titleOut")} submitLabel={t("common.save")} canSubmit={complete} onSubmit={save} onClose={onClose}>
      <FormField label={t("cashbook.form.fund")}>
        <Select aria-label={t("cashbook.form.fund")} value={fund} onValueChange={(value) => setFund(value as "cash" | "bank")} rootClassName="w-full"
          options={[{ value: "cash", label: t("cashbook.fundCash") }, { value: "bank", label: t("cashbook.fundBank") }]} />
      </FormField>
      <FormField label={t("cashbook.categoryLabel")}>
        <Select aria-label={t("cashbook.categoryLabel")} value={category} onValueChange={(value) => setCategory(value as Category)} rootClassName="w-full"
          options={CATEGORIES[type].map((value) => ({ value, label: t(`cashbook.categories.${value}`) }))} />
      </FormField>
      {fund === "bank" && accountOptions.length > 0 && (
        <FormField label={t("cashbook.account")} wide>
          <Select aria-label={t("cashbook.account")} value={bankAccountId} onValueChange={setBankAccountId} options={accountOptions} rootClassName="w-full" />
        </FormField>
      )}
      <FormField label={t("cashbook.form.amount")}>
        <MoneyInput aria-label={t("cashbook.form.amount")} value={amount || ""} placeholder="0" onChange={(value) => setAmount(value ?? 0)} className={moneyFieldClassName} />
      </FormField>
      <DocumentTimeField label={t("documentTime.cash")} value={occurredAt} onChange={setOccurredAt} />
      <FormField label={t(type === "in" ? "cashbook.payer" : "cashbook.recipient")} wide>
        <Input aria-label={t(type === "in" ? "cashbook.payer" : "cashbook.recipient")} value={counterparty} maxLength={200} onChange={(event) => setCounterparty(event.target.value)} className="w-full" />
      </FormField>
      <FormField label={t("cashbook.form.note")} wide>
        <Input aria-label={t("cashbook.form.note")} value={note} placeholder={t("cashbook.notePlaceholder")} onChange={(event) => setNote(event.target.value)} className="w-full" />
      </FormField>
      {debtHint && <FormHint>{debtHint}</FormHint>}
    </CashbookFormDialog>
  );
}

/** Full-screen phone form that also hides the tab bar while open. */
function PhoneSheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const sheetRef = useRef<HTMLDivElement>(null);
  useModalLayer({ onEscape: onClose, elementRef: sheetRef });
  useHideMobileTabBar();
  return <div ref={sheetRef} role="dialog" aria-modal="true" className="fixed inset-0 z-[110] overflow-y-auto bg-canvas lg:hidden">{children}</div>;
}
