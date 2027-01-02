import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * LumaListTotalsCard with centred metrics separated by hairlines. `large` is the
 * SuppliersView variant (subheadline titles, headline values, 22pt title row).
 */
export function MobileListTotalsCard({ metrics, large = false }: { metrics: Array<{ id: string; title: string; value: ReactNode; tone?: string }>; large?: boolean }) {
  return (
    // Full-bleed like the iOS list row (listRowInsets 0); -mb-0.5 offsets the list shell's 8px gap to iOS's 6pt.
    <div className="-mx-ios-inset -mb-0.5 flex items-start rounded-[8px] bg-surface px-3.5 py-3 lg:hidden">
      {metrics.map((metric, index) => (
        <div key={metric.id} className="contents">
          {index > 0 && (
            <span className="mx-2.5 flex h-[54px] w-px shrink-0 items-center" aria-hidden="true">
              <span className="h-[38px] w-px bg-black/[0.08] dark:bg-white/[0.08]" />
            </span>
          )}
          <div className="min-w-0 flex-1 text-center">
            <div
              className={cn(
                "flex items-start justify-center text-ios-label-secondary",
                large ? "h-[22px] text-[15px] leading-5" : "h-[34px] text-[12px] leading-4",
              )}
            >
              {metric.title}
            </div>
            <div
              className={cn(
                "whitespace-nowrap font-semibold tabular-nums",
                large ? "mt-0.5 text-[length:clamp(13px,4.4vw,17px)] leading-[22px]" : "mt-[5px] text-[length:clamp(10px,3.25vw,13px)] leading-[18px]",
                metric.tone,
              )}
            >
              {metric.value}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
