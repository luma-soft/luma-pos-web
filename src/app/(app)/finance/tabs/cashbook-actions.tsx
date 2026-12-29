"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowLeftRight, Calculator, Download, MoreHorizontal, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LumaActionMenu } from "@/components/ui/action-menu";
import type { TransferAccountOption } from "@/components/use-transfer-accounts";
import { CashTxForm } from "../../cashbook/cash-tx-form";
import { CashCountDialog, FundTransferDialog } from "../../cashbook/fund-dialogs";

export type CashbookAccount = TransferAccountOption & { balance: number };
type Dialog = "in" | "out" | "transfer" | "count";

/** Everything that can be done from the cashbook: vouchers, moving money, counting it, Excel. */
export function CashbookActions({ bankAccounts, cashBalance, fund, accountId }: {
  /** Enabled accounts money can go through, default first. */
  bankAccounts: CashbookAccount[];
  cashBalance: number;
  /** Fund and account on screen, preselected in the forms. */
  fund?: "cash" | "bank";
  accountId?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const params = useSearchParams();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);
  const saved = () => {
    close();
    router.refresh();
  };
  const exportExcel = () => window.location.assign(`/finance/cashbook-export?${params.toString()}`);
  const phoneButton = "flex min-h-12 items-center justify-center gap-2 rounded-full bg-surface text-[15px] font-medium text-ios-accent active:opacity-60";

  // One wrapper, so the page's spacing between sections never lands on an open dialog.
  return (
    <div>
      <div className="flex items-center gap-2 max-lg:hidden">
        <Button type="button" onClick={() => setDialog("in")}><Plus aria-hidden="true" />{t("cashbook.actions.in")}</Button>
        <Button type="button" onClick={() => setDialog("out")}><Plus aria-hidden="true" />{t("cashbook.actions.out")}</Button>
        <LumaActionMenu
          label={t("cashbook.actions.more")}
          icon={MoreHorizontal}
          iconOnly
          className="grid size-11 place-items-center rounded-lg border border-border bg-surface text-slate-600 hover:bg-surface-2 dark:text-slate-300"
          items={[
            { key: "transfer", label: t("cashbook.actions.transfer"), icon: ArrowLeftRight, disabled: bankAccounts.length === 0, onSelect: () => setDialog("transfer") },
            { key: "count", label: t("cashbook.actions.count"), icon: Calculator, onSelect: () => setDialog("count") },
            { key: "export", label: t("cashbook.actions.export"), icon: Download, onSelect: exportExcel },
          ]}
        />
      </div>
      {/* Phones: the full-width "Tạo phiếu thu chi" button of CashbookView, then the two fund actions. */}
      <div className="space-y-2.5 lg:hidden">
        <button type="button" onClick={() => setDialog("out")} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-ios-accent text-[17px] font-medium text-white active:opacity-80">
          <Plus className="size-5" aria-hidden="true" />{t("mobile.finance.createEntry")}
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" disabled={bankAccounts.length === 0} onClick={() => setDialog("transfer")} className={`${phoneButton} disabled:opacity-40`}>
            <ArrowLeftRight className="size-4" aria-hidden="true" />{t("cashbook.actions.transfer")}
          </button>
          <button type="button" onClick={() => setDialog("count")} className={phoneButton}>
            <Calculator className="size-4" aria-hidden="true" />{t("cashbook.actions.count")}
          </button>
        </div>
      </div>

      {(dialog === "in" || dialog === "out") && (
        <CashTxForm initialType={dialog} initialFund={fund} initialAccountId={accountId} bankAccounts={bankAccounts} onClose={close} onSaved={saved} />
      )}
      {dialog === "transfer" && <FundTransferDialog bankAccounts={bankAccounts} cashBalance={cashBalance} initialAccountId={accountId} onClose={close} onSaved={saved} />}
      {dialog === "count" && (
        <CashCountDialog bankAccounts={bankAccounts} cashBalance={cashBalance} initialFund={fund} initialAccountId={accountId} onClose={close} onSaved={saved} />
      )}
    </div>
  );
}
