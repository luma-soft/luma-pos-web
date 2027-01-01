"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { useAppDataRefresh } from "@/components/app-data-sync-provider";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { confirmOrderTransfer } from "@/lib/actions/orders";
import { settleAction } from "@/lib/settle-action";
import { formatCurrency } from "@/lib/utils";

/** A transfer sold offline whose money nobody has seen, with the button to say it arrived. */
export function AwaitingTransfer({ paymentId, amount, canConfirm }: { paymentId: string; amount: number; canConfirm: boolean }) {
  const t = useTranslations();
  // Repaints reliably; router.refresh() alone can leave the old mark on screen.
  const { refresh, refreshing } = useAppDataRefresh();
  const dialog = useConfirmDialog();
  const [busy, setBusy] = useState(false);

  async function confirm() {
    const confirmed = await dialog.confirm({
      title: t("pos.transfer.confirmTitle", { amount: formatCurrency(amount) }),
      description: t("pos.transfer.confirmBody"),
      confirmLabel: t("pos.transfer.confirm"),
    });
    if (!confirmed) return;
    setBusy(true);
    const result = await settleAction(confirmOrderTransfer(paymentId));
    setBusy(false);
    if (result.ok) refresh();
    else await dialog.alert({ description: t.has(result.error) ? t(result.error) : t("errors.serverError"), variant: "destructive" });
  }

  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[13px] font-semibold">
      <span className="text-ios-orange lg:text-warn">{t("pos.transfer.awaiting")}</span>
      {canConfirm && (
        <button type="button" onClick={() => void confirm()} disabled={busy || refreshing} className="inline-flex min-h-11 items-center gap-1.5 text-ios-accent disabled:opacity-50 lg:min-h-0 lg:text-primary-600 lg:hover:underline">
          {(busy || refreshing) && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
          {t("pos.transfer.confirm")}
        </button>
      )}
    </div>
  );
}
