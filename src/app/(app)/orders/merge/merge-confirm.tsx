"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, GitMerge, Pencil } from "lucide-react";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { settleAction } from "@/lib/settle-action";
import { withListFilters } from "@/lib/list-return-navigation";
import { Routes } from "@/lib/routes";
import { mergeOrders } from "@/lib/actions/order-edit";
import { isInstalledApp } from "@/lib/installed-app";

export function MergeConfirm({ ids, disabled }: { ids: string[]; disabled: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const confirmDialog = useConfirmDialog();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    if (disabled || busy || confirming) return;
    setConfirming(true);
    const accepted = await confirmDialog.confirm({
      title: t("merge.confirmTitle"),
      description: t("merge.confirmMessage", { count: ids.length }),
      confirmLabel: t("merge.confirm", { count: ids.length }),
      cancelLabel: t("common.cancel"),
      variant: "warning",
    });
    setConfirming(false);
    if (!accepted || disabled || busy) return;

    setBusy(true);
    setError("");
    const res = await settleAction(mergeOrders(ids));
    setBusy(false);
    if (res.ok) router.push(withListFilters(Routes.salesOrder(res.data.id, "completed")));
    else setError(t(res.error as never));
  }

  // Merge-on-save: POS loads the selected invoices as one cart. Nothing is
  // written until the cashier saves there, so no confirmation is needed here.
  function editInPos() {
    if (disabled || busy || confirming) return;
    const sp = new URLSearchParams({ sourceMode: "merge", mergeOrderIds: ids.join(",") });
    // Same as "Sửa đơn" on an invoice: POS opens in its own tab.
    const href = `${Routes.POS}?${sp.toString()}`;
    if (isInstalledApp()) router.push(href);
    else window.open(href, "_blank", "noopener,noreferrer");
  }

  const locked = disabled || busy || confirming;

  return (
    <div className="flex flex-col items-end gap-2 max-lg:items-stretch">
      {error && <p className="text-sm text-er">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 max-lg:flex-col-reverse max-lg:items-stretch">
        <button
          onClick={editInPos} disabled={locked}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 sm:w-auto dark:bg-surface dark:text-slate-200 lg:min-h-0 lg:min-w-0 max-lg:h-[50px] max-lg:rounded-[14px] max-lg:text-[17px] max-lg:font-semibold"
        >
          <Pencil className="w-4 h-4" />
          {t("merge.mergeAndEdit")}
        </button>
        <button
          onClick={confirm} disabled={locked}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primary-700 disabled:opacity-50 sm:w-auto lg:min-h-0 lg:min-w-0 max-lg:h-[50px] max-lg:rounded-[14px] max-lg:bg-ios-accent max-lg:text-[17px] max-lg:font-semibold"
        >
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitMerge className="w-4 h-4" />}
          {t("merge.confirm", { count: ids.length })}
        </button>
      </div>
    </div>
  );
}
