"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { FitText } from "@/components/fit-text";

/** Fills the empty order with what sells now; search and scan stay above it. */
export function PosRecentlySold({ items }: {
  items: { key: string; name: string; price: string; thumbnail: ReactNode; onAdd: () => void }[];
}) {
  const t = useTranslations("pos");
  return (
    <section className="px-ios-inset py-4 lg:p-3">
      <h2 className="text-[17px] font-semibold leading-[22px] lg:text-sm">{t("recentlySold")}</h2>
      <p className="mt-0.5 text-[13px] text-ios-label-secondary lg:text-xs lg:text-slate-500">{t("recentlySoldHint")}</p>
      <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-2.5 lg:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
        {items.map(({ key, name, price, thumbnail, onAdd }) => (
          <div
            key={key}
            role="button"
            tabIndex={0}
            onClick={onAdd}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              event.preventDefault();
              onAdd();
            }}
            className="flex min-h-[76px] cursor-pointer items-start gap-2.5 rounded-[14px] border border-border bg-surface p-2.5 text-left active:bg-black/[0.04] lg:min-h-16 lg:rounded-xl lg:hover:border-primary-300 lg:hover:bg-primary-50/40 dark:lg:hover:bg-primary-950/30"
          >
            {/* The whole tile adds the product; the picture must not open the viewer. */}
            <span className="pointer-events-none shrink-0 [&>*]:!size-10 [&>*]:!rounded-[10px]" aria-hidden="true">{thumbnail}</span>
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[15px] font-semibold leading-5 lg:text-sm">{name}</span>
              <FitText className="mt-0.5 block text-[13px] font-bold tabular-nums text-ios-accent max-lg:truncate lg:text-primary-600" minScale={0.7}>{price}</FitText>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
