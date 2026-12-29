"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { RowPreviewModal } from "@/components/data-table";
import { DocumentTimeField, documentTimePayload } from "@/components/document-time-field";
import { MobileFormHeader } from "@/components/mobile-form-header";
import { Button } from "@/components/ui/button";
import { Input, inputVariants } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { transferAccountOption, type TransferAccountOption } from "@/components/use-transfer-accounts";
import { createCashTransfer, recordCashCount } from "@/lib/actions/cashbook";
import { settleAction } from "@/lib/settle-action";
import { cn, formatCurrency } from "@/lib/utils";

type Account = TransferAccountOption & { balance: number };
type DialogProps = { bankAccounts: Account[]; initialAccountId?: string; onClose: () => void; onSaved: () => void };

/** Amount fields look like the text fields beside them. */
export const moneyFieldClassName = cn(inputVariants(), "w-full text-right tabular-nums");

/** The account on screen when it can be used, otherwise the default one. */
export function preferredAccountId(accounts: TransferAccountOption[], chosen?: string) {
  return (accounts.find((account) => account.id === chosen) ?? accounts.find((account) => account.isDefault) ?? accounts[0])?.id ?? "";
}

/** Shared frame of the cashbook forms: a centred dialog, full screen on phones. */
export function CashbookFormDialog({ title, submitLabel, canSubmit, onSubmit, onClose, children }: {
  title: string;
  submitLabel: string;
  canSubmit: boolean;
  /** Saves; resolves to an error message key when it did not. */
  onSubmit: () => Promise<string | null>;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTranslations();
  const formId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    const errorKey = await onSubmit();
    setBusy(false);
    if (errorKey) setError(t.has(errorKey as never) ? t(errorKey as never) : t("errors.serverError"));
  }

  return (
    <RowPreviewModal
      open
      onClose={() => { if (!busy) onClose(); }}
      size="lg"
      title={title}
      closeLabel={t("common.close")}
      mobileHeader={<MobileFormHeader title={title} onCancel={onClose} submitLabel={t("common.save")} formId={formId} submitting={busy} />}
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" form={formId} disabled={!canSubmit || busy} loading={busy}>{submitLabel}</Button>
        </div>
      }
    >
      <form id={formId} onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {children}
        {error && <p role="alert" className="text-sm font-medium text-er sm:col-span-2">{error}</p>}
      </form>
    </RowPreviewModal>
  );
}

export function FormField({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cn("min-w-0", wide && "sm:col-span-2")}>
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      {children}
    </div>
  );
}

export function FormHint({ children }: { children: ReactNode }) {
  return <p className="rounded-lg bg-surface-2 px-3 py-2 text-sm text-slate-600 dark:text-slate-300 sm:col-span-2">{children}</p>;
}

/** Money moved between the cash fund and a bank account, or between two bank accounts. */
export function FundTransferDialog({ bankAccounts, cashBalance, initialAccountId, onClose, onSaved }: DialogProps & { cashBalance: number }) {
  const t = useTranslations();
  const [from, setFrom] = useState("cash");
  const [to, setTo] = useState(() => preferredAccountId(bankAccounts, initialAccountId));
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const [occurredAt, setOccurredAt] = useState("");

  async function submit() {
    const result = await settleAction(createCashTransfer({ from, to, amount, note, occurredAt: documentTimePayload(occurredAt) }));
    if (!result.ok) return result.error;
    onSaved();
    return null;
  }

  const sides = [
    { value: "cash", label: t("cashbook.fundCash"), description: formatCurrency(cashBalance) },
    ...bankAccounts.map((account) => ({ ...transferAccountOption(account), description: formatCurrency(account.balance) })),
  ];
  // Choosing the other side's fund swaps the two, so they are never the same.
  const chooseFrom = (value: string) => { if (value === to) setTo(from); setFrom(value); };
  const chooseTo = (value: string) => { if (value === from) setFrom(to); setTo(value); };

  return (
    <CashbookFormDialog title={t("cashbook.transfer.title")} submitLabel={t("common.save")} canSubmit={amount > 0 && to !== ""} onSubmit={submit} onClose={onClose}>
      <FormField label={t("cashbook.transfer.from")}>
        <Select aria-label={t("cashbook.transfer.from")} value={from} onValueChange={chooseFrom} options={sides} rootClassName="w-full" />
      </FormField>
      <FormField label={t("cashbook.transfer.to")}>
        <Select aria-label={t("cashbook.transfer.to")} value={to} onValueChange={chooseTo} options={sides} rootClassName="w-full" />
      </FormField>
      <FormField label={t("cashbook.form.amount")}>
        <MoneyInput aria-label={t("cashbook.form.amount")} value={amount || ""} onChange={(value) => setAmount(value ?? 0)} placeholder="0" className={moneyFieldClassName} />
      </FormField>
      <DocumentTimeField label={t("documentTime.cash")} value={occurredAt} onChange={setOccurredAt} />
      <FormField label={t("cashbook.form.note")} wide>
        <Input aria-label={t("cashbook.form.note")} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder={t("cashbook.transfer.notePlaceholder")} className="w-full" />
      </FormField>
      <FormHint>{t("cashbook.transfer.hint")}</FormHint>
    </CashbookFormDialog>
  );
}

/** Compare the money really there with the book, and adjust the book when they differ. */
export function CashCountDialog({ bankAccounts, cashBalance, initialFund, initialAccountId, onClose, onSaved }: DialogProps & { cashBalance: number; initialFund?: "cash" | "bank" }) {
  const t = useTranslations();
  const [target, setTarget] = useState(() => (initialFund === "bank" && preferredAccountId(bankAccounts, initialAccountId)) || "cash");
  const [actual, setActual] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const account = bankAccounts.find((item) => item.id === target);
  const balance = account ? account.balance : cashBalance;
  const difference = actual === null ? null : actual - balance;

  async function submit() {
    const result = await settleAction(recordCashCount({
      fund: account ? "bank" : "cash",
      bankAccountId: account?.id ?? null,
      actualAmount: actual ?? 0,
      expectedBalance: balance,
      note,
    }));
    if (!result.ok) return result.error;
    onSaved();
    return null;
  }

  return (
    <CashbookFormDialog title={t("cashbook.count.title")} submitLabel={t("cashbook.count.submit")} canSubmit={difference !== null && difference !== 0} onSubmit={submit} onClose={onClose}>
      <FormField label={t("cashbook.form.fund")}>
        <Select aria-label={t("cashbook.form.fund")} value={target} onValueChange={setTarget} rootClassName="w-full"
          options={[{ value: "cash", label: t("cashbook.fundCash") }, ...bankAccounts.map(transferAccountOption)]} />
      </FormField>
      <FormField label={t("cashbook.count.actual")}>
        <MoneyInput aria-label={t("cashbook.count.actual")} value={actual ?? ""} onChange={setActual} placeholder="0" className={moneyFieldClassName} />
      </FormField>
      <dl className="divide-y divide-border-soft rounded-lg border border-border px-3 text-sm sm:col-span-2">
        <div className="flex justify-between gap-3 py-2.5"><dt className="text-slate-500">{t("cashbook.count.book")}</dt><dd className="font-semibold tabular-nums">{formatCurrency(balance)}</dd></div>
        <div className="flex justify-between gap-3 py-2.5">
          <dt className="text-slate-500">{t("cashbook.count.difference")}</dt>
          <dd className={cn("font-semibold tabular-nums", difference !== null && difference > 0 && "text-ok", difference !== null && difference < 0 && "text-er")}>
            {difference === null ? "—" : difference === 0 ? t("cashbook.count.match") : `${difference > 0 ? "+" : ""}${formatCurrency(difference)}`}
          </dd>
        </div>
      </dl>
      <FormField label={t("cashbook.count.reason")} wide>
        <Input aria-label={t("cashbook.count.reason")} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder={t("cashbook.transfer.notePlaceholder")} className="w-full" />
      </FormField>
      <FormHint>{t("cashbook.count.hint")}</FormHint>
    </CashbookFormDialog>
  );
}
