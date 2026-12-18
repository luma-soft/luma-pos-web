import { cn } from "@/lib/utils";

/**
 * Box classes of the report cards, shared by report-dashboard and the loading
 * skeleton (reports-skeleton) so the skeleton keeps the real layout on phones.
 */

export const reportKpiGridClass = "grid grid-cols-6 gap-3 lg:grid-cols-5";

export function reportKpiCardClass({ featured, wideMobile, thirdMobile }: { featured?: boolean; wideMobile?: boolean; thirdMobile?: boolean }) {
  return cn(
    "col-span-3 min-h-[112px] snap-start rounded-xl border bg-surface p-4 lg:col-span-1 max-lg:rounded-[18px]",
    featured ? "border-primary-500 max-lg:border-border" : "border-border",
    wideMobile && "col-span-6",
    thirdMobile && "col-span-2 p-3 lg:p-4",
  );
}

export const reportKpiLabelClass = "flex items-center gap-1 text-xs font-bold text-slate-700 max-lg:text-[15px] max-lg:font-normal max-lg:text-ios-label-secondary dark:text-slate-300";

export function reportSurfaceClass(flush?: boolean) {
  return cn("overflow-hidden rounded-xl border border-border bg-surface max-lg:rounded-[22px] max-lg:border-0", !flush && "p-4 max-lg:p-ios-inset", flush && "max-lg:overflow-visible max-lg:bg-transparent");
}

export function reportSurfaceTitleClass(flush?: boolean) {
  return flush
    ? "border-b border-border px-4 py-3 text-sm font-black max-lg:border-0 max-lg:px-1 max-lg:pb-2.5 max-lg:pt-0 max-lg:text-[17px] max-lg:font-semibold"
    : "mb-3 text-sm font-black max-lg:text-[17px] max-lg:font-semibold";
}

/** KpiCarousel's track (Invoices tab): two tiles per screen on phones. */
export const reportKpiCarouselClass = "grid snap-x grid-flow-col auto-cols-[calc(50%-0.375rem)] grid-cols-none gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:col-span-1 lg:grid-flow-row lg:auto-cols-auto lg:grid-cols-5 lg:overflow-visible lg:pb-0";
