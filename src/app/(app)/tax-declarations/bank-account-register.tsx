"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Landmark } from "lucide-react";
import { Select } from "@/components/ui/select";
import { updateBankTaxRegistration } from "@/lib/actions/accounting";
import type { getAccountingAuxiliaryBooks } from "@/lib/data/accounting";
import { settleAction } from "@/lib/settle-action";

type Accounts = Awaited<ReturnType<typeof getAccountingAuxiliaryBooks>>["bankAccounts"];
const STATUSES = ["not_declared", "declared", "inactive"] as const;

/** Bank accounts and e-wallets for form 01/BK-STK, taken from the payment settings. */
export function BankAccountRegister({ accounts }: { accounts: Accounts }) {
  const t = useTranslations("taxDeclarations");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const columns = "grid-cols-1 sm:grid-cols-[1fr_1fr_190px]";
  return (
    <section className="overflow-hidden rounded-card border border-border bg-surface shadow-e1">
      <div className="px-4 py-3">
        <h2 className="flex items-center gap-2 font-bold"><Landmark className="h-5 w-5 text-primary-700" aria-hidden="true" />{t("bank.title")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("bank.hint")}</p>
        {error && <p role="alert" className="mt-1 text-sm font-medium text-er">{error}</p>}
      </div>
      <div className={`hidden gap-3 bg-surface-2 px-4 py-3 text-xs font-bold text-slate-500 sm:grid ${columns}`}>
        <span>{t("bank.account")}</span><span>{t("bank.owner")}</span><span>{t("bank.status")}</span>
      </div>
      {accounts.length === 0 ? <p className="border-t border-border p-10 text-center text-sm text-slate-500">{t("bank.empty")}</p> : accounts.map((account) => (
        <div key={account.id} className={`grid gap-2 border-t border-border px-4 py-3 sm:items-center sm:gap-3 ${columns}`}>
          <div><div className="font-bold">{account.accountNumber}</div><div className="text-xs text-slate-500">{account.bankCode}</div></div>
          <div>{account.accountName}</div>
          <Select
            value={account.status}
            disabled={pending}
            aria-label={`${t("bank.status")} ${account.accountNumber}`}
            onValueChange={(status) => startTransition(async () => {
              const result = await settleAction(updateBankTaxRegistration(account.id, status as (typeof STATUSES)[number]));
              setError(result.ok ? "" : t("actionFailed"));
              if (result.ok) router.refresh();
            })}
            options={STATUSES.map((value) => ({ value, label: t(`bank.statuses.${value}`) }))}
          />
        </div>
      ))}
    </section>
  );
}
