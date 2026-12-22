import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { GroupTabs } from "@/components/group-tabs";
import { HistoryBackLink } from "@/components/history-back-link";
import { Text } from "@/components/ui/text";
import { Routes } from "@/lib/routes";
import { REPORT_TABS } from "./report-tabs";

const REPORT_FILTER_PARAMS = ["period", "range", "from", "to", "customerId", "customer", "q", "source"] as const;

/** Padding of the reports body; shared with the loading skeleton so nothing shifts. */
export const REPORTS_MAIN_CLASS = "p-3 sm:p-5 lg:p-6";

/**
 * Reports header, shared by the page and its loading skeleton (the skeleton
 * passes placeholders for the period label and the filter buttons).
 */
export function ReportsHeader({
  title,
  backLabel,
  periodLabel,
  mobileFilter,
  desktopActions,
}: {
  title: string;
  backLabel: string;
  periodLabel: ReactNode;
  mobileFilter: ReactNode;
  desktopActions: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-surface">
      {/* Phones: ReportsView's bar — back, centred title with the period, filter button. */}
      <div className="px-ios-inset pb-1 pt-[calc(env(safe-area-inset-top)+0.5rem)] lg:hidden">
        <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2">
          {/* Opened from the Home revenue card, notifications or the More list: back returns there. */}
          <HistoryBackLink fallbackHref={Routes.More} aria-label={backLabel} data-button-radius="pill" className="grid size-11 place-items-center rounded-full border border-black/[0.06] bg-surface/90 shadow-[0_2px_10px_rgb(0_0_0/0.08)]">
            <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden="true" />
          </HistoryBackLink>
          <div className="min-w-0 text-center">
            <h1 className="truncate text-[17px] font-semibold">{title}</h1>
            <p className="truncate text-[13px] text-ios-label-secondary">{periodLabel}</p>
          </div>
          {mobileFilter}
        </div>
        <div className="mt-1"><GroupTabs base={Routes.Reports} items={REPORT_TABS} preserveParams={REPORT_FILTER_PARAMS} edgeToEdge={false} linkClassName="h-11" /></div>
      </div>
      <div className="hidden lg:block">
        <div className="flex min-h-[58px] items-center px-6 pt-2">
          <Text as="h1" weight="bold" className="text-2xl" text={title} />
        </div>
        {/* Narrow windows: the actions wrap below, so no tab hides behind them. */}
        <div className="flex flex-wrap items-end justify-between gap-y-2 px-6 pb-2">
          <div className="min-w-fit flex-1 pr-6"><GroupTabs base={Routes.Reports} items={REPORT_TABS} preserveParams={REPORT_FILTER_PARAMS} /></div>
          <div className="flex shrink-0 items-center gap-3">{desktopActions}</div>
        </div>
      </div>
    </header>
  );
}
