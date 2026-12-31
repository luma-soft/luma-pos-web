"use client";

import { useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronLeft, ListFilter, type LucideIcon } from "lucide-react";
import { FilterTriggerButton } from "@/components/list-search-filter";
import { DetailCloseContext, MobileActionSheet, MobileDetailNav } from "@/components/mobile-detail-nav";
import { normalizeSearch } from "@/lib/normalize";
import { cn } from "@/lib/utils";

/** Screens the offline lists open; the same records the online rows open. */
export type OpenRecord = (screen: "order" | "customer" | "supplier" | "returnDoc", id: string) => void;

export function formatSavedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

export function matchesQuery(query: string, ...fields: Array<string | null | undefined>) {
  const needle = normalizeSearch(query.trim());
  if (!needle) return true;
  return fields.some((field) => field && normalizeSearch(field).includes(needle));
}

/** Empty list card, like the online tables show. */
export function OfflineEmpty({ icon: Icon, children }: { icon?: LucideIcon; children: ReactNode }) {
  return (
    <div className="m-4 rounded-card border border-dashed border-border bg-surface p-12 text-center text-slate-400">
      {Icon && <Icon className="mx-auto mb-3 h-10 w-10 opacity-60" aria-hidden="true" />}
      <p className="font-medium">{children}</p>
    </div>
  );
}

/** A record opened from a list: the online detail bar on phones, a plain title row on desktop. */
export function OfflineDetailScreen({ title, menu, desktopActions, onBack, children }: {
  title: ReactNode;
  /** Phones: the "…" button of the detail bar. */
  menu?: ReactNode;
  desktopActions?: ReactNode;
  onBack: () => void;
  children: ReactNode;
}) {
  const t = useTranslations();
  return (
    <DetailCloseContext.Provider value={onBack}>
      <div className="min-h-full bg-canvas pb-6">
        <MobileDetailNav title={title} trailing={menu} />
        <div className="sticky top-0 z-20 flex min-h-[58px] items-center gap-3 border-b border-border bg-surface px-6 max-lg:hidden">
          <button
            type="button"
            onClick={onBack}
            aria-label={t("common.back")}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-[17px] font-bold">{title}</h1>
          {desktopActions}
        </div>
        <div className="lg:mx-auto lg:max-w-3xl lg:pt-4">{children}</div>
      </div>
    </DetailCloseContext.Provider>
  );
}

/**
 * The choices that work on the saved data, behind the online filter button:
 * a menu on phones, a segmented control on desktop.
 */
export function OfflineFilterMenu<T extends string>({ label, options, value, onChange, circle = false }: {
  label: string;
  /** The first option is the unfiltered list. */
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  /** Round toolbar button (Reports), phones only, instead of the square one beside a search field. */
  circle?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      {circle ? (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={label}
          data-button-radius="pill"
          className="grid size-11 place-items-center rounded-full border border-black/[0.06] bg-surface/90 text-ios-accent shadow-[0_2px_10px_rgb(0_0_0/0.08)] lg:hidden"
        >
          <ListFilter className="size-[22px]" strokeWidth={2.2} aria-hidden="true" />
        </button>
      ) : (
        <FilterTriggerButton ref={buttonRef} className="lg:hidden" label={label} active={value !== options[0]?.value} onClick={() => setOpen(true)} />
      )}
      <MobileActionSheet open={open} onClose={() => setOpen(false)} anchorRef={buttonRef} title={label}>
        <div role="group" aria-label={label}>
          {options.map((option) => (
            <button key={option.value} type="button" data-menu-action aria-pressed={option.value === value} onClick={() => { setOpen(false); onChange(option.value); }}>
              {option.value === value && <Check aria-hidden="true" />}
              {option.label}
            </button>
          ))}
        </div>
      </MobileActionSheet>
      {!circle && <OfflineSegmented label={label} options={options} value={value} onChange={onChange} />}
    </>
  );
}

/** Desktop counterpart of the phone menu. */
export function OfflineSegmented<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<{ value: T; label: string }>; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex h-9 shrink-0 items-center gap-0.5 rounded-lg border border-border bg-surface p-0.5 max-lg:hidden">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-full rounded-md px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
            option.value === value ? "bg-primary-50 text-primary-700 dark:bg-primary-950/50 dark:text-primary-300" : "text-slate-500 hover:bg-surface-2",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
