"use client";

import { ArrowUpRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { RowPreviewModal } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { notificationHref } from "./notification-actions";
import { notificationActionLabel, notificationCategory, type NotificationRow } from "./notification-view-model";
import { InboxCategoryIcon, inboxIconTone, inboxTime } from "./notifications-table";
import { cn } from "@/lib/utils";

/** Desktop detail of one inbox row: what happened, to which document, by whom, and its first lines. */
export function NotificationDetailModal({
  row,
  pending,
  onClose,
  onAction,
}: {
  row: NotificationRow | null;
  pending: boolean;
  onClose: () => void;
  onAction: (row: NotificationRow) => void;
}) {
  const t = useTranslations("notifications.inbox");
  const locale = useLocale();
  if (!row) return null;
  const { fields = [], items = [], moreItems = 0 } = row.details ?? {};
  const time = inboxTime(row, locale, t("recent"));
  return (
    <RowPreviewModal
      open
      size="lg"
      onClose={onClose}
      closeLabel={t("detail.close")}
      title={t("detail.title")}
      subtitle={`${t(`categories.${notificationCategory(row.category)}`)} · ${time}`}
      footer={notificationHref(row.action) ? (
        <div className="flex justify-end">
          <Button disabled={pending} onClick={() => onAction(row)}>
            {notificationActionLabel(row.action, locale) ?? t("actions.open")}
            <ArrowUpRight className="size-4" />
          </Button>
        </div>
      ) : undefined}
    >
      <div className="space-y-5 text-sm">
        <div className="flex items-start gap-3">
          <div className={cn("grid size-11 shrink-0 place-items-center rounded-xl", inboxIconTone(row))}>
            <InboxCategoryIcon row={row} />
          </div>
          <div className="min-w-0">
            <h2 className="break-words text-base font-bold leading-6">{row.title}</h2>
            <p className="mt-0.5 break-words leading-6 text-slate-600">{row.body}</p>
          </div>
        </div>
        {fields.length > 0 && (
          <dl className="grid gap-x-8 gap-y-4 border-t border-border-soft pt-5 sm:grid-cols-2">
            {fields.map((field, index) => (
              <div key={`${field.key}-${index}`} className="min-w-0">
                <dt className="text-xs text-slate-500">{field.label}</dt>
                <dd className="mt-1 whitespace-pre-wrap break-words font-semibold tabular-nums">{field.value}</dd>
              </div>
            ))}
          </dl>
        )}
        {items.length > 0 && (
          <section className="border-t border-border-soft pt-5">
            <h3 className="text-xs text-slate-500">{t("detail.items")}</h3>
            <ul className="mt-2 divide-y divide-border-soft">
              {items.map((item, index) => (
                <li key={index} className="flex items-baseline gap-4 py-2">
                  <span className="min-w-0 flex-1 break-words font-medium">{item.name}</span>
                  <span className="shrink-0 tabular-nums text-slate-500">{item.quantity}</span>
                  <span className="w-28 shrink-0 text-right font-semibold tabular-nums">{item.total}</span>
                </li>
              ))}
            </ul>
            {moreItems > 0 && <p className="pt-1 text-slate-500">{t("detail.moreItems", { count: moreItems })}</p>}
          </section>
        )}
      </div>
    </RowPreviewModal>
  );
}
