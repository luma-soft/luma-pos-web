"use client";

import type { ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ListFilter, Plus, Search } from "lucide-react";
import { MobileBackButton } from "@/components/mobile-back-button";
import { MobileDetailHeader } from "@/components/mobile-detail-header";
import { MobileInventoryCatalogSkeleton } from "@/components/mobile-inventory-catalog-skeleton";
import { MobileDocumentListSkeleton, MobileMovementsSkeleton, MobilePricingSkeleton, MobileStockSkeleton } from "@/components/mobile-skeletons";
import { MobileTopBar } from "@/components/mobile-ui";
import { Routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { AccountingFiguresSkeleton } from "./accounting/accounting-mobile";
import { INVENTORY_PAGE_CLASS, InventoryHeader } from "./inventory/inventory-header";
import { SALES_PAGE_CLASS, SalesHeader } from "./sales/sales-header";

const fill = "bg-black/[0.08] dark:bg-white/[0.08]";
const circle = "grid size-11 shrink-0 place-items-center rounded-full border border-black/[0.06] bg-surface/90 shadow-[0_2px_10px_rgb(0_0_0/0.08)] dark:border-white/10";

function Bar({ className }: { className: string }) {
  return <span className={cn("block rounded", fill, className)} aria-hidden="true" />;
}

/** The iOS navigation bar of a pushed screen: back, centred title and room for a trailing button. */
function NavBar({ title, back, trailing, surface }: { title?: string; back: string; trailing?: ReactNode; surface?: boolean }) {
  return (
    <div className={cn("grid grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 px-ios-inset pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]", surface ? "bg-surface" : "bg-canvas")}>
      <MobileBackButton fallbackHref={back} />
      {title ? <h1 className="truncate text-center text-[17px] font-semibold">{title}</h1> : <Bar className="mx-auto h-4 w-32" />}
      {trailing ? <span className={cn(circle, "text-ios-accent")} aria-hidden="true">{trailing}</span> : <span aria-hidden="true" />}
    </div>
  );
}

/** Forms opened from a list: "Hủy" on the left, centred title. */
function FormBar({ title, compact }: { title: string; compact?: boolean }) {
  const t = useTranslations();
  return (
    <div className={cn("flex items-center gap-2 bg-canvas px-ios-inset", compact ? "pt-[env(safe-area-inset-top)]" : "pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]")}>
      <span className="inline-flex min-h-11 w-20 shrink-0 items-center text-[17px] text-ios-accent">{t("common.cancel")}</span>
      <h1 className="min-w-0 flex-1 truncate text-center text-[17px] font-semibold">{title}</h1>
      <span className="w-20 shrink-0" aria-hidden="true" />
    </div>
  );
}

function Segments({ labels, active, className }: { labels: string[]; active: number; className?: string }) {
  return (
    <div className={cn("grid auto-cols-fr grid-flow-col rounded-full bg-ios-accent/10 p-1", className)} aria-hidden="true">
      {labels.map((label, index) => (
        <span key={label} className={cn("grid min-h-10 place-items-center rounded-full text-[17px]", index === active ? "bg-ios-accent font-semibold text-white" : "text-ios-label")}>{label}</span>
      ))}
    </div>
  );
}

function SearchRow({ placeholder, filter = true, add }: { placeholder?: string; filter?: boolean; add?: boolean }) {
  const square = "grid size-12 shrink-0 place-items-center rounded-[15px] border border-ios-stroke/60 bg-surface text-ios-accent";
  return (
    <div className="flex items-center gap-ios-search" aria-hidden="true">
      <span className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-2xl border border-ios-stroke/50 bg-[rgb(118_118_128/0.12)] pl-3.5 pr-3 text-[17px] text-ios-label-secondary">
        <Search className="size-[19px] shrink-0" strokeWidth={2.2} />
        <span className="truncate">{placeholder}</span>
      </span>
      {filter && <span className={square}><ListFilter className="size-[22px]" strokeWidth={2.2} /></span>}
      {add && <span className={square}><Plus className="size-6" strokeWidth={2.2} /></span>}
    </div>
  );
}

/** White rounded cards on the grouped background, for screens made of sections. */
function Cards({ heights, className }: { heights: number[]; className?: string }) {
  return (
    <div className={cn("space-y-ios-section px-ios-inset pt-2", className)} aria-hidden="true">
      {heights.map((height, index) => (
        <div key={index} className="space-y-3 rounded-[22px] bg-surface p-ios-inset" style={{ height }}>
          <Bar className="h-4 w-2/5" />
          <Bar className="h-3 w-3/5" />
        </div>
      ))}
    </div>
  );
}

/** Settings-style groups: a title line over rows with an icon. */
function Groups({ rows, rowHeight }: { rows: number[]; rowHeight: number }) {
  return (
    <div className="space-y-ios-section px-ios-inset pt-2" aria-hidden="true">
      {rows.map((count, group) => (
        <div key={group}>
          <div className="flex h-7 items-center px-ios-inset"><Bar className="h-3.5 w-28" /></div>
          <div className="overflow-hidden rounded-[22px] bg-surface">
            {Array.from({ length: count }, (_, row) => (
              <div key={row} className="group flex items-center gap-4 pl-ios-inset">
                <Bar className="size-[22px] shrink-0 rounded-md" />
                <span className={cn("flex min-w-0 flex-1 items-center", row < count - 1 && "border-b border-border")} style={{ height: rowHeight }}>
                  <Bar className={cn("h-3.5", row % 2 ? "w-24" : "w-36")} />
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Rows({ count = 8 }: { count?: number }) {
  return (
    <div aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="space-y-2.5 border-b border-border px-ios-inset py-3.5">
          <div className="flex justify-between"><Bar className="h-4 w-40" /><Bar className="h-4 w-16" /></div>
          <Bar className="h-3 w-3/5" />
          <Bar className="h-2.5 w-1/3" />
        </div>
      ))}
    </div>
  );
}

function useScreen(): { surface?: boolean; content: ReactNode } {
  const t = useTranslations();
  const params = useSearchParams();
  const path = usePathname();
  const tab = params.get("tab");
  const more = <Bar className="size-[22px] rounded-full" />;
  switch (path) {
    case "/sales":
      return { surface: true, content: (
        <div className={SALES_PAGE_CLASS}>
          <SalesHeader />
          <div className="mb-4"><SearchRow add /></div>
          <MobileDocumentListSkeleton label={t("common.loading")} />
        </div>
      ) };
    case "/inventory": {
      const active = tab ?? "products";
      return { surface: true, content: (
        <div className={INVENTORY_PAGE_CLASS}>
          <InventoryHeader activeTab={active} />
          {active === "products" ? <MobileInventoryCatalogSkeleton />
            : active === "stock" ? <MobileStockSkeleton label={t("common.loading")} />
              : active === "pricing" ? <MobilePricingSkeleton label={t("common.loading")} />
              : active === "movements" ? <MobileMovementsSkeleton label={t("common.loading")} />
                : <><div className="mb-4"><SearchRow add /></div><MobileDocumentListSkeleton label={t("common.loading")} /></>}
        </div>
      ) };
    }
    case "/services":
      return { surface: true, content: (
        <>
          <NavBar surface title={t("mobile.projects.title")} back={Routes.More} trailing={<Plus className="size-6" strokeWidth={2.4} />} />
          <div className="px-ios-inset">
            <div className="flex h-[42.5px] items-center"><Bar className="h-3.5 w-24" /></div>
            <div className="pb-3"><SearchRow placeholder={t("mobile.projects.search")} /></div>
          </div>
          <div className="h-px bg-border" />
          <Rows />
        </>
      ) };
    case "/services/jobs":
      return { surface: true, content: (
        <>
          <NavBar surface title={t("mobile.serviceJobs.title")} back={Routes.More} />
          <div className="px-ios-inset pb-2.5 pt-1">
            <Segments labels={[t("mobile.serviceJobs.today"), t("mobile.serviceJobs.week")]} active={params.get("scope") === "week" ? 1 : 0} />
          </div>
          <Rows count={5} />
        </>
      ) };
    case "/accounting":
      return { surface: true, content: (
        <>
          <NavBar surface title={t("mobile.accounting.title")} back={Routes.More} />
          <div className="flex h-11 items-center gap-[22px] border-b border-border px-4">{[130, 88, 72].map((width) => <span key={width} style={{ width }}><Bar className="h-3.5" /></span>)}</div>
          <AccountingFiguresSkeleton />
        </>
      ) };
    case "/tax-declarations":
      return { content: (
        <>
          <MobileTopBar
            leading={<MobileBackButton fallbackHref={Routes.More} />}
            title={t("taxDeclarations.title")}
            subtitle={<span className="inline-block h-3 w-20 rounded bg-black/[0.08] align-middle dark:bg-white/[0.08]" />}
          />
          <div className="px-3"><div className="mt-3 h-11 w-36 rounded-lg border border-border bg-surface" /></div>
          <Cards heights={[140, 220, 160]} className="px-3 pt-5" />
        </>
      ) };
    case "/finance":
      return { content: (
        <>
          <NavBar title={t("mobile.finance.title")} back={Routes.More} />
          <div className="px-ios-inset pb-3 pt-1">
            <Segments labels={[t("mobile.finance.tabSummary"), t("mobile.finance.tabCashbook")]} active={tab === "summary" ? 0 : 1} />
          </div>
          {tab === "summary" ? (
            <div className="px-ios-inset pt-4" aria-hidden="true">
              <div className="h-12 rounded-full bg-ios-accent/10" />
              <Bar className="mb-[13px] mt-[25px] h-4 w-24" />
              <div className="grid grid-cols-2 gap-2">
                {[0, 1, 2, 3].map((i) => <div key={i} className="h-[126px] rounded-[15px] bg-black/[0.06] dark:bg-white/[0.06]" />)}
              </div>
            </div>
          ) : (
            <div className="px-ios-inset pt-4" aria-hidden="true">
              <Bar className="mt-1 h-4 w-20" />
              <div className="mt-5 grid grid-cols-2 gap-3">{[0, 1].map((i) => <div key={i} className="h-[114.5px] rounded-[18px] border border-border bg-surface" />)}</div>
              <div className="mt-4 flex h-10 items-center gap-6">{[78, 46, 40, 84].map((width, i) => <span key={i} style={{ width }}><Bar className="h-4" /></span>)}</div>
              <div className="mt-4 h-12 rounded-xl bg-ios-accent/50" />
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">{[0, 1].map((i) => <div key={i} className="h-12 rounded-xl bg-surface" />)}</div>
              <Bar className="mt-6 h-4 w-24" />
              <div className="mt-[22px] h-44 rounded-[18px] bg-surface" />
            </div>
          )}
        </>
      ) };
    case "/settings":
      // ?tab= opens one section, whose title is not known here.
      return { content: tab
        ? <><NavBar back={Routes.Settings} /><Cards heights={[260, 200, 160]} /></>
        : <><NavBar title={t("mobile.settings.title")} back={Routes.More} /><Groups rows={[4, 2, 1, 1, 4]} rowHeight={62} /></> };
    case "/settings/print":
    case "/settings/labels": {
      const print = path === "/settings/print";
      return { content: (
        <>
          <NavBar title={print ? t("printSettings.title") : t("labelSettings.title")} back={Routes.Settings} trailing={more} />
          {print && <div className="flex gap-2 overflow-hidden px-ios-inset pt-2" aria-hidden="true">{[158, 72, 124].map((width) => <span key={width} className="h-10 shrink-0 rounded-full bg-surface" style={{ width }} />)}</div>}
          <Cards heights={print ? [64, 184, 420] : [450, 240]} className={print ? "pt-10" : "pt-9"} />
        </>
      ) };
    }
    case "/tools":
      return { content: params.get("tool")
        ? <><NavBar back={Routes.Tools} /><Cards heights={[220, 220, 160]} /></>
        : <><NavBar title={t("toolsCenter.title")} back={Routes.More} /><Groups rows={[1, 1]} rowHeight={88} /></> };
    case "/tools/electrical-labels":
      return { content: (
        <>
          <NavBar title={t("electricalLabels.title")} back={Routes.Tools} />
          <p className="px-ios-inset pb-3 pt-1 text-[15px] leading-5 text-ios-label-secondary">{t("electricalLabels.description")}</p>
          <Cards heights={[276, 420]} />
        </>
      ) };
    case "/library":
      return { content: (
        <>
          <NavBar title={t("mediaLibrary.title")} back={Routes.More} trailing={<Plus className="size-6" strokeWidth={2.4} />} />
          <div className="flex h-[26px] items-end px-ios-inset"><Bar className="h-3 w-52" /></div>
          <div className="px-ios-inset py-3"><SearchRow placeholder={t("mediaLibrary.searchPlaceholder")} /></div>
          <div className="grid grid-cols-2 gap-3 px-ios-inset" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className={cn("aspect-square rounded-2xl", fill)} />)}
          </div>
        </>
      ) };
    case "/purchases/new":
      return { content: <><FormBar title={t("purchases.createNew")} /><FormBody /></> };
    case "/purchase-returns/new":
      return { content: <><FormBar title={t("purchaseReturns.createTitle")} /><FormBody /></> };
    case "/stocktakes/new":
      return { content: <><FormBar compact title={t("stocktakes.mobile.title")} /><Cards heights={[228, 244, 78]} className="pt-[65px]" /><FormFooter buttons={2} /></> };
    case "/internal-use/new":
      return { content: (
        <>
          <MobileDetailHeader flush backHref={`${Routes.Inventory}?tab=internal`} backLabel={t("common.back")} title={t("internalUse.formTitle")} />
          <div className="space-y-3 px-3 pt-3" aria-hidden="true">
            <div className="h-11 rounded-xl border border-border bg-surface" />
            <div className="h-[136px] rounded-xl bg-surface/60" />
            <div className="h-80 rounded-[18px] border border-border bg-surface" />
          </div>
          <FormFooter buttons={2} />
        </>
      ) };
    default: {
      // Detail screens: the record's card, then its groups; the name is not known yet.
      const back = path.startsWith("/customers/") ? Routes.Customers : path.startsWith("/suppliers/") ? Routes.Suppliers : Routes.More;
      return { content: <><NavBar back={back} trailing={back === Routes.More ? undefined : more} /><Cards heights={back === Routes.Suppliers ? [91, 76, 96] : [98, 152, 130]} /></> };
    }
  }
}

/** Purchase and supplier-return forms: product search over the supplier card. */
function FormBody() {
  return (
    <>
      <div className="flex gap-2 px-ios-inset pt-1" aria-hidden="true">
        <span className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface" />
        <span className="size-11 rounded-xl border border-border bg-surface" />
      </div>
      <Cards heights={[104]} className="pt-3" />
      <FormFooter />
    </>
  );
}

/** The form's action bar, in its place from the first frame. */
function FormFooter({ buttons = 1 }: { buttons?: 1 | 2 }) {
  return (
    <div className="keyboard-bar fixed inset-x-0 bottom-0 z-30 flex gap-3 border-t border-black/[0.08] bg-surface px-ios-inset pb-[calc(var(--bottom-safe)+0.75rem)] pt-3 dark:border-white/10" aria-hidden="true">
      <span className={cn("h-[50px] rounded-[14px]", buttons === 2 ? cn("flex-1", fill) : "flex-1")} />
      <span className={cn("h-[50px] rounded-[14px] bg-ios-accent/50", buttons === 2 ? "flex-1" : "w-36")} />
    </div>
  );
}

/**
 * What a phone shows while a page without its own loading.tsx is on its way:
 * that page's navigation bar with its real title, over an outline of its first
 * section. One placeholder for all of them (the invoice list's) made every
 * other screen jump to a different layout when its data arrived.
 */
export function PhoneRouteLoading() {
  const t = useTranslations();
  const { surface, content } = useScreen();
  return (
    <div role="status" aria-label={t("common.loading")} aria-busy="true" className={cn("min-h-dvh pb-6 lg:hidden", surface ? "bg-surface" : "bg-canvas")}>
      {content}
    </div>
  );
}
