"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { TriangleAlert } from "lucide-react";
import { RowPreviewModal } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { resolveTransfer } from "@/lib/actions/cashbook";
import type { getUnclaimedTransfers } from "@/lib/actions/cashbook";
import { customerIdPrefixOf } from "@/lib/payments/debt-reference";
import { settleAction } from "@/lib/settle-action";
import { formatCurrency, formatDate } from "@/lib/utils";

type Transfer = Awaited<ReturnType<typeof getUnclaimedTransfers>>[number];
type Resolution = "record" | "dismiss";

const SHOWN = 3;

/** Money the bank reported that no invoice explains: book it or put it aside. */
export function UnclaimedTransfers({ transfers }: { transfers: Transfer[] }) {
  const t = useTranslations("cashbook.unclaimed");
  const tRoot = useTranslations();
  const router = useRouter();
  const [showAll, setShowAll] = useState(false);
  const [target, setTarget] = useState<{ transfer: Transfer; resolution: Resolution } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (transfers.length === 0) return null;

  function open(transfer: Transfer, resolution: Resolution) {
    setReason("");
    setError("");
    setTarget({ transfer, resolution });
  }

  async function submit() {
    if (!target || busy || reason.trim().length < 3) return;
    setBusy(true);
    setError("");
    const result = await settleAction(resolveTransfer({ eventId: target.transfer.id, resolution: target.resolution, reason: reason.trim() }));
    setBusy(false);
    if (!result.ok) return setError(tRoot(result.error as never));
    setTarget(null);
    router.refresh();
  }

  const account = (transfer: Transfer) => [transfer.bankCode, transfer.accountNumber].filter(Boolean).join(" · ") || "—";
  const rows = showAll ? transfers : transfers.slice(0, SHOWN);
  return (
    <section aria-label={t("title", { count: transfers.length })} className="mb-5 overflow-hidden rounded-card border border-amber-300 bg-surface max-lg:mb-4 max-lg:rounded-[18px] dark:border-amber-900">
      <header className="flex items-start gap-2 bg-amber-50 px-4 py-3 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-semibold max-lg:text-[17px]">{t("title", { count: transfers.length })}</h3>
          <p className="text-xs max-lg:text-[13px]">{t("hint")}</p>
        </div>
      </header>
      <ul className="divide-y divide-border">
        {rows.map((transfer) => (
          <li key={transfer.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-0 flex-1 basis-60">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <strong className="text-base tabular-nums text-ok">+{formatCurrency(transfer.amount)}</strong>
                <span className="text-xs text-slate-500 max-lg:text-[13px]">{account(transfer)} · {formatDate(transfer.transferredAt)}</span>
              </div>
              <p className="truncate text-sm text-slate-600 dark:text-slate-300" title={transfer.content ?? undefined}>{transfer.content || t("noContent")}</p>
              {transfer.matchStatus === "wrong_amount" && <p className="text-xs text-warn max-lg:text-[13px]">{t(customerIdPrefixOf(transfer.content) ? "exceedsDebt" : "wrongAmount")}</p>}
            </div>
            <div className="flex gap-2">
              {/* A wrong amount belongs to a saved invoice: booking it whole would count the money twice. */}
              {transfer.matchStatus !== "wrong_amount" && <Button type="button" size="sm" className="max-lg:min-h-11" onClick={() => open(transfer, "record")} text={t("record")} />}
              <Button type="button" size="sm" variant="outline" className="max-lg:min-h-11" onClick={() => open(transfer, "dismiss")} text={t("dismiss")} />
            </div>
          </li>
        ))}
      </ul>
      {transfers.length > SHOWN && (
        <button type="button" onClick={() => setShowAll((value) => !value)} className="min-h-11 w-full border-t border-border text-sm font-semibold text-primary-600 hover:bg-surface-2">
          {showAll ? t("showLess") : t("showAll", { count: transfers.length })}
        </button>
      )}
      <RowPreviewModal
        open={target != null}
        onClose={() => { if (!busy) setTarget(null); }}
        size="md"
        title={target ? t(target.resolution === "record" ? "recordTitle" : "dismissTitle") : ""}
        subtitle={target ? `${formatCurrency(target.transfer.amount)} · ${account(target.transfer)}` : undefined}
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setTarget(null)} tx="common.cancel" />
            <Button type="button" loading={busy} disabled={busy || reason.trim().length < 3} onClick={() => void submit()} text={target ? t(target.resolution) : ""} />
          </div>
        )}
      >
        {target && (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">{t(target.resolution === "record" ? "recordHint" : "dismissHint")}</p>
            <label className="block text-sm font-medium">
              {t("reason")}
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={240}
                rows={3}
                placeholder={t(target.resolution === "record" ? "recordPlaceholder" : "dismissPlaceholder")}
                className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-base font-normal lg:text-sm"
              />
            </label>
            {error && <p role="alert" className="text-sm text-er">{error}</p>}
          </div>
        )}
      </RowPreviewModal>
    </section>
  );
}
