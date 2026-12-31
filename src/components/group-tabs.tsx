"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Text } from "@/components/ui/text";

export interface GroupTab {
  tab: string;
  labelKey: string;
  count?: number;
}

/** Thanh tab cho trang gộp (Bán hàng/Kho hàng/Đối tác/Tài chính) — đổi tab qua ?tab=. */
export function GroupTabs({
  base,
  items,
  activeTab,
  preserveParams = [],
  edgeToEdge = true,
  linkClassName,
  nativeMobileStyle = false,
  mobileSegmented = false,
}: {
  base: string;
  items: readonly GroupTab[];
  /** When the URL does not carry ?tab=, e.g. in the offline shell. */
  activeTab?: string;
  preserveParams?: readonly string[];
  edgeToEdge?: boolean;
  linkClassName?: string;
  /** 56px/3px iOS section tabs; opt in only for native-matched mobile pages. */
  nativeMobileStyle?: boolean;
  /** Native two-option segmented bar for secondary mobile pages. */
  mobileSegmented?: boolean;
}) {
  const t = useTranslations();
  const sp = useSearchParams();
  const requestedTab = activeTab ?? sp.get("tab");
  const active = items.some((item) => item.tab === requestedTab) ? requestedTab : items[0]?.tab;

  function tabHref(tab: string) {
    const nextParams = new URLSearchParams();
    nextParams.set("tab", tab);
    for (const key of preserveParams) {
      const value = sp.get(key);
      if (value) nextParams.set(key, value);
    }
    return `${base}?${nextParams.toString()}`;
  }

  return (
    <div className="relative">
      <div className={cn(
        "flex snap-x snap-mandatory items-center gap-3 overflow-x-auto overscroll-x-contain scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:gap-1",
        nativeMobileStyle && "gap-5",
        mobileSegmented && "w-full gap-1 rounded-full bg-primary-50/75 p-[3px] dark:bg-primary-950/30 lg:w-auto lg:gap-1 lg:rounded-none lg:bg-transparent lg:p-0",
        edgeToEdge && "-mx-4 px-4 sm:-mx-6 sm:px-6",
      )}>
        {items.map((it) => {
          const on = it.tab === active;
          return (
            <Link
              key={it.tab}
              href={tabHref(it.tab)}
              aria-current={on ? "page" : undefined}
              data-button-radius={mobileSegmented ? "pill" : undefined}
              className={cn(
                "shrink-0 snap-start items-center gap-2 border-b-2 px-0.5 text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 sm:text-xs lg:h-9 lg:min-w-0 lg:rounded-[10px] lg:border-b-0 lg:px-3.5 lg:font-semibold",
                nativeMobileStyle && "border-b-[3px] text-[15px] font-semibold sm:text-[15px] lg:border-b-0 lg:text-xs",
                on
                  ? "border-primary-600 text-primary-700 dark:text-primary-300 lg:bg-primary-50 lg:dark:bg-primary-950/40"
                  : "border-transparent text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 lg:text-slate-500 lg:hover:bg-surface-2",
                linkClassName,
                nativeMobileStyle
                  ? "inline-flex h-14 min-h-14 min-w-11 lg:h-11 lg:min-h-11 lg:min-w-0"
                  : "inline-flex h-11 min-h-11 min-w-11 sm:h-11 sm:min-h-11 sm:min-w-11 md:h-11 md:min-h-11 md:min-w-11",
                mobileSegmented && "flex-1 justify-center rounded-full border-b-0 px-2 text-[13px] lg:flex-none lg:justify-start lg:rounded-[10px] lg:px-3.5 lg:text-xs",
                mobileSegmented && (on
                  ? "bg-primary-600 text-white dark:text-white lg:bg-primary-50 lg:text-primary-700 lg:dark:bg-primary-950/40 lg:dark:text-primary-300"
                  : "bg-transparent text-slate-600 hover:bg-surface/70 lg:text-slate-500 lg:hover:bg-surface-2"),
              )}
            >
              <Text as="span" size="xs" weight="semibold" className={nativeMobileStyle ? "text-current text-[15px] lg:text-xs" : "text-current"} text={t(it.labelKey)} />
              {it.count != null && it.count > 0 && (
                <Text as="span" weight="bold" className="min-w-4 h-4 px-1 rounded-full bg-surface-2 text-[9px] font-mono grid place-items-center text-current" text={it.count} />
              )}
            </Link>
          );
        })}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-surface via-surface/80 to-transparent lg:hidden"
      />
    </div>
  );
}
