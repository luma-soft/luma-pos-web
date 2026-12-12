"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, GitMerge, Pencil } from "lucide-react";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { withListFilters } from "@/lib/list-return-navigation";
import { Routes } from "@/lib/routes";
import { mergeOrders } from "@/lib/actions/order-edit";

type MergeTarget = "detail" | "pos";

export function MergeConfirm({ ids, disabled }: { ids: string[]; disabled: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const confirmDialog = useConfirmDialog();
  const [busy, setBusy] = useState<MergeTarget | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");

  async function confirm(target: MergeTarget) {
    if (disabled || busy || confirming) return;
    setConfirming(true);
    const accepted = await confirmDialog.confirm({
      title: t("merge.confirmTitle"),
      description: target === "pos"
        ? `${t("merge.confirmMessage", { count: ids.length })} ${t("merge.confirmEditNote")}`
        : t("merge.confirmMessage", { count: ids.length }),
      confirmLabel: target === "pos" ? t("merge.mergeAndEdit") : t("merge.confirm", { count: ids.length }),
      cancelLabel: t("common.cancel"),
      variant: "warning",
    });
    setConfirming(false);
    if (!accepted || disabled || busy) return;

    setBusy(target);
    setError("");
    const res = await mergeOrders(ids);
    setBusy(null);
    if (!res.ok) {
      setError(t(res.error as never));
      return;
    }
    if (target === "detail") {
      router.push(withListFilters(Routes.salesOrder(res.data.id, "completed")));
      return;
    }
    // Open the new merged invoice in POS edit mode so lines, notes and prices
    // can be corrected right away (same flow as "Sửa đơn" on its detail page).
    const sp = new URLSearchParams({
      sourceMode: "edit",
      sourceKind: "invoice",
      sourceOrderId: res.data.id,
      sourceCode: res.data.code,
    });
    router.push(`${Routes.POS}?${sp.toString()}`);
  }

  const locked = disabled || busy !== null || confirming;

  return (
    <div className="flex flex-col items-end gap-2 max-lg:items-stretch">
      {error && <p className="text-sm text-er">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2 max-lg:flex-col-reverse max-lg:items-stretch">
        <button
          onClick={() => confirm("pos")} disabled={locked}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-border bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 sm:w-auto dark:bg-surface dark:text-slate-200 lg:min-h-0 lg:min-w-0 max-lg:h-[50px] max-lg:rounded-[14px] max-lg:text-[17px] max-lg:font-semibold"
        >
          {busy === "pos" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pencil className="w-4 h-4" />}
          {t("merge.mergeAndEdit")}
        </button>
        <button
          onClick={() => confirm("detail")} disabled={locked}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-primary-700 disabled:opacity-50 sm:w-auto lg:min-h-0 lg:min-w-0 max-lg:h-[50px] max-lg:rounded-[14px] max-lg:bg-ios-accent max-lg:text-[17px] max-lg:font-semibold"
        >
          {busy === "detail" ? <Loader2 className="w-4 h-4 animate-spin" /> : <GitMerge className="w-4 h-4" />}
          {t("merge.confirm", { count: ids.length })}
        </button>
      </div>
    </div>
  );
}
