"use client";

import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import { isReportTab, type ReportTab } from "./report-tabs";
import { reportKpiCardClass, reportKpiCarouselClass, reportKpiGridClass, reportKpiLabelClass, reportSurfaceClass, reportSurfaceTitleClass } from "./report-layout";

/**
 * Phone body of the reports loading state, one layout per tab, built from the
 * same boxes as report-dashboard (report-layout) so nothing moves when the data
 * arrives. Text lines are inline bars inside elements with the real font size,
 * so every line keeps the real line height.
 */

const fill = "bg-black/[0.08] dark:bg-white/[0.08]";

/** A text placeholder: an inline bar, `w` wide, inside the line it stands for. */
function Line({ w, className }: { w: number | string; className?: string }) {
  // The wrapper keeps a line box (and so the line height) even inside flex rows.
  return <span aria-hidden="true" className="min-w-0"><span className={cn("inline-block h-[0.72em] max-w-full rounded-[4px] align-middle", fill, className)} style={{ width: w }} /></span>;
}

/** Several placeholder lines of one text block (each on its own line). */
function Lines({ widths }: { widths: (number | string)[] }) {
  return <>{widths.map((w, index) => <span key={index} className="block"><Line w={w} /></span>)}</>;
}

function Block({ h, className, w }: { h: number; w?: number; className?: string }) {
  return <span aria-hidden="true" className={cn("block rounded-[6px]", fill, w == null && "w-full", className)} style={{ height: h, width: w }} />;
}

/** KpiCard / StaticKpi (report-dashboard). */
function Kpi({ label, value, featured, wideMobile, thirdMobile, delta = true, tallDelta = false, noteLines = 0 }: {
  label: number;
  value: number;
  featured?: boolean;
  wideMobile?: boolean;
  thirdMobile?: boolean;
  delta?: boolean;
  /** A "points" delta in a third-width tile wraps its pill onto two lines. */
  tallDelta?: boolean;
  noteLines?: number;
}) {
  return (
    <div className={reportKpiCardClass({ featured, wideMobile, thirdMobile })}>
      <div className={reportKpiLabelClass}><Line w={label} /></div>
      {/* 24px value; its line height comes from the desktop size class: text-3xl (featured), text-lg (third-width), else the body's 1.5. */}
      <div className={cn("mt-2 truncate text-[24px] font-bold", featured ? "leading-[1.2]" : thirdMobile ? "leading-[1.5556]" : "leading-[1.5]")}><Line w={value} /></div>
      {noteLines > 0 && <div className="mt-2 text-[11px]"><Lines widths={Array.from({ length: noteLines }, (_, index) => (index === noteLines - 1 ? "60%" : "95%"))} /></div>}
      {/* Delta: a 10px pill (py-0.5) and its caption, which wraps under it in a half-width tile. */}
      {delta && (
        <div className={cn("mt-2 flex gap-2 text-[10px]", wideMobile ? "items-center" : "flex-col items-start")}>
          <span className={cn("w-12 rounded-md", tallDelta ? "h-[34px]" : "h-[19px]", fill)} />
          <span className="leading-[15px]"><Line w={64} /></span>
        </div>
      )}
    </div>
  );
}

function Surface({ title, subtitle, flush, children }: { title: number; subtitle?: number; flush?: boolean; children: React.ReactNode }) {
  return (
    <section className={reportSurfaceClass(flush)}>
      <h2 className={reportSurfaceTitleClass(flush)}><Line w={title} />{subtitle != null && <> <Line w={subtitle} /></>}</h2>
      {children}
    </section>
  );
}

function Legend({ items }: { items: number[] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-x-5 gap-y-2 text-[11px]">
      {items.map((w, index) => <span key={index} className="inline-flex items-center gap-2"><span className={cn("h-0.5 w-4", fill)} /><Line w={w} /></span>)}
    </div>
  );
}

/** TrendChart / OrderTrendChart: a 224px plot (h-56). */
function Chart() {
  return <Block h={224} className="rounded-[10px]" />;
}

/**
 * ReportMobileRow list (reportMobileListClassName). Invoice and stock rows have
 * a two-line subtitle; customer names are 44px tap targets.
 */
function Rows({ count = 8, subtitleLines = 1, tallTitle = false }: { count?: number; subtitleLines?: 1 | 2; tallTitle?: boolean }) {
  return (
    <div className="overflow-hidden rounded-[14px] bg-surface px-3">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={cn("flex items-center gap-3 py-2", index > 0 && "shadow-[inset_0_1px_0_var(--color-border)]")}>
          <span className={cn("size-5 shrink-0 rounded-full", fill)} aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className={cn("flex items-center text-[15px] leading-5", tallTitle && "min-h-11")}><Line w={index % 2 ? 120 : 150} /></div>
            <div className="mt-0.5 text-[12px] leading-4"><Lines widths={subtitleLines === 2 ? [200, 90] : [index % 2 ? 150 : 180]} /></div>
          </div>
          <div className="shrink-0 text-[15px]"><Line w={72} /></div>
        </div>
      ))}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <>
      <div className={reportKpiGridClass}>
        <Kpi label={96} value={120} featured />
        <Kpi label={96} value={120} />
        <Kpi label={72} value={110} />
        <Kpi label={88} value={80} />
        <Kpi label={80} value={90} />
      </div>
      <Surface title={170}>
        <Legend items={[88, 64, 96, 92]} />
        <Chart />
      </Surface>
      <div className="grid gap-4">
        <Surface title={130}>
          <div className="grid grid-cols-2 gap-3">
            {[0, 1].map((index) => (
              <div key={index} className="rounded-lg bg-canvas p-3">
                <div className="text-xs"><Line w={64} /></div>
                <div className="mt-1 text-xl font-black"><Line w={96} /></div>
              </div>
            ))}
          </div>
          <div className={cn("mt-4 h-2 rounded-full", fill)} aria-hidden="true" />
          <div className="mt-2 flex justify-between gap-2 text-xs"><Line w={110} /><Line w={120} /></div>
          <p className="mt-2 text-[11px]"><Line w="90%" /></p>
        </Surface>
        <Surface title={150}>
          <ul className="space-y-3">
            {[0, 1].map((index) => (
              <li key={index}>
                <div className="flex items-center justify-between gap-3 text-sm"><Line w={100} /><Line w={84} /></div>
                <div className="mt-1 flex items-center gap-3 text-[11px]">
                  <span className={cn("h-1.5 flex-1 rounded-full", fill)} />
                  <span className="w-28 text-right"><Line w={90} /></span>
                </div>
              </li>
            ))}
          </ul>
        </Surface>
      </div>
      {/* StaffCard: title with its note (two lines), header row and one row per staff member. */}
      <Surface title={120} subtitle={230} flush>
        <div className={cn("h-8", fill)} aria-hidden="true" />
        {[0, 1].map((index) => (
          <div key={index} className="flex h-10 items-center justify-between gap-4 px-4 text-sm"><Line w={90} /><Line w={60} /></div>
        ))}
      </Surface>
    </>
  );
}

function InvoicesSkeleton() {
  return (
    <>
      <div>
        <div className={reportKpiCarouselClass}>
          <Kpi label={80} value={70} featured />
          <Kpi label={96} value={120} />
          <Kpi label={96} value={120} />
        </div>
        <div className="mt-2 flex justify-center gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => <span key={index} className={cn("h-1.5 w-1.5 rounded-full", fill)} />)}
        </div>
      </div>
      <Surface title={170}>
        <Legend items={[56, 52, 60]} />
        <Chart />
      </Surface>
      {/* StatusCard ×4: icon, label, count and delta pill. */}
      <div className="grid grid-cols-4 gap-2">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="flex min-w-0 flex-col items-center gap-1 rounded-xl border border-border bg-surface p-2 text-center">
            <span className={cn("size-6 rounded-full", fill)} aria-hidden="true" />
            <div className="w-full">
              <div className="text-[10px] leading-[15px]"><Line w="80%" /></div>
              <div className="text-lg"><Line w={24} /></div>
              <div className={cn("mx-auto mt-2 h-[19px] w-10 rounded-md", fill)} />
            </div>
          </div>
        ))}
      </div>
      {/* HourHeatmap: title with its note, the 7-day grid, busiest hour. */}
      <Surface title={150} subtitle={230}>
        <Block h={295} className="rounded-[8px]" />
        <p className="mt-3 text-xs"><Line w={180} /></p>
      </Surface>
      <Surface title={130} flush><Rows subtitleLines={2} /></Surface>
    </>
  );
}

function ProductsSkeleton() {
  return (
    <>
      <div className={reportKpiGridClass}>
        <Kpi label={96} value={60} />
        <Kpi label={80} value={60} />
        <Kpi label={64} value={70} thirdMobile />
        <Kpi label={64} value={70} thirdMobile />
        <Kpi label={56} value={50} thirdMobile tallDelta />
      </div>
      <Surface title={190}>
        <Legend items={[88, 64]} />
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="grid grid-cols-[18px_minmax(0,140px)_1fr_64px] items-center gap-2 text-[11px]">
              <Line w={8} />
              <Line w={index % 2 ? 90 : 120} />
              <span className={cn("h-3 rounded-sm", fill)} style={{ width: `${90 - index * 12}%` }} />
              <span className="text-right"><Line w={48} /></span>
            </div>
          ))}
        </div>
      </Surface>
      {/* HighlightCard ×3: best profit, lowest margin, most returned. */}
      <div className="grid gap-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4">
            <span className={cn("size-10 shrink-0 rounded-full", fill)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-xs"><Line w={110} /></div>
              <div className="text-xs"><Line w={150} /></div>
              <div className="text-lg font-black"><Line w={90} /></div>
              {index < 2 && <div className="text-[10px]"><Line w={80} /></div>}
            </div>
          </div>
        ))}
      </div>
      {/* CategoryCard: name and revenue, bar underneath. */}
      <Surface title={150}>
        <ul className="space-y-3">
          {[0, 1, 2].map((index) => (
            <li key={index} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <Line w={index % 2 ? 80 : 110} />
              <div className="text-right"><span className="block"><Line w={80} /></span><span className="block text-[11px]"><Line w={90} /></span></div>
              <span className={cn("col-span-2 h-3 rounded-sm", fill)} style={{ width: `${90 - index * 25}%` }} />
            </li>
          ))}
        </ul>
      </Surface>
      <Surface title={130} flush><Rows /></Surface>
    </>
  );
}

function CustomersSkeleton() {
  return (
    <>
      <div className={reportKpiGridClass}>
        <Kpi label={88} value={40} featured />
        <Kpi label={88} value={40} />
        <Kpi label={96} value={40} />
        <Kpi label={96} value={120} />
        <Kpi label={96} value={120} wideMobile />
      </div>
      {/* New vs returning: four comparison rows, then the trend chart. */}
      <Surface title={200}>
        <div className="grid gap-5">
          <div className="text-sm">
            <div className="flex justify-end gap-6 pb-3"><Line w={72} /><Line w={72} /></div>
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className={cn("flex items-center gap-6 py-3", index > 0 && "border-t border-border-soft")}>
                <span className="flex-1"><Line w={100} /></span><Line w={72} /><Line w={72} />
              </div>
            ))}
          </div>
          <Chart />
        </div>
      </Surface>
      <div className="grid gap-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4">
            <span className={cn("size-11 shrink-0 rounded-full", fill)} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <div className="text-[11px]"><Line w={120} /></div>
              <div className="text-xl font-black"><Line w={90} /></div>
              {index !== 1 && <div className="text-[10px]"><Line w={140} /></div>}
            </div>
          </div>
        ))}
        <div className="rounded-xl border border-border bg-surface p-4 text-sm">
          <Line w={180} />
          <p className="mt-1 text-xs leading-relaxed"><Lines widths={["95%", "70%"]} /></p>
        </div>
      </div>
      <Surface title={150} flush><Rows tallTitle /></Surface>
    </>
  );
}

function InventorySkeleton() {
  return (
    <>
      <div className={reportKpiGridClass}>
        <Kpi label={110} value={120} featured delta={false} noteLines={2} />
        <Kpi label={80} value={50} delta={false} />
        <Kpi label={100} value={50} delta={false} noteLines={1} />
        <Kpi label={90} value={40} delta={false} />
        <Kpi label={80} value={40} wideMobile delta={false} />
      </div>
      <Surface title={120} subtitle={220} flush><Rows subtitleLines={2} /></Surface>
    </>
  );
}

const BODIES: Record<ReportTab, () => React.ReactNode> = {
  overview: OverviewSkeleton,
  invoices: InvoicesSkeleton,
  products: ProductsSkeleton,
  customers: CustomersSkeleton,
  inventory: InventorySkeleton,
};

/** The tab being loaded decides the layout (the URL already holds it while the page streams). */
export function ReportsBodySkeleton() {
  const requested = useSearchParams().get("tab");
  const Body = BODIES[isReportTab(requested) ? requested : "overview"];
  return <div className="space-y-4 lg:hidden"><Body /></div>;
}
