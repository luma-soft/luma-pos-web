import { cn, formatCurrency } from "@/lib/utils";
import type { DashboardData, DashboardRange } from "@/lib/data/dashboard";
import { formatCompactCurrency } from "./dashboard-parts";

export interface RevenueBucket {
  key: string;
  /** Short axis label (e.g. "14h", "18/12"). */
  label: string;
  /** Second axis line, e.g. weekday on the 7-day view. */
  sub?: string;
  /** Full label for the tooltip. */
  title: string;
  revenue: number;
  grossProfit: number;
  current: boolean;
}

const DOW_SHORT_VI = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const DOW_SHORT_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/**
 * Turns the sparse analytics series into one bucket per hour (today) or per
 * day (other ranges), so empty hours/days still show on the axis.
 */
export function buildRevenueBuckets(
  series: DashboardData["analyticsSeries"],
  range: DashboardRange,
  locale: string,
  now = new Date(),
): RevenueBucket[] {
  const byKey = new Map(series.map((row) => [row.key, row]));
  const dow = locale === "en" ? DOW_SHORT_EN : DOW_SHORT_VI;

  if (range === "today") {
    const today = dayKey(now);
    const hours = series.map((row) => Number(row.key.slice(11, 13))).filter(Number.isFinite);
    const first = Math.min(7, ...hours);
    const last = Math.max(21, now.getHours(), ...hours);
    const buckets: RevenueBucket[] = [];
    for (let h = first; h <= last; h++) {
      const row = byKey.get(`${today}-${pad(h)}`);
      buckets.push({
        key: `${today}-${pad(h)}`,
        label: `${h}h`,
        title: `${pad(h)}:00 – ${pad(h)}:59`,
        revenue: row?.revenue ?? 0,
        grossProfit: row?.grossProfit ?? 0,
        current: h === now.getHours(),
      });
    }
    return buckets;
  }

  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (range === "7d") start.setDate(start.getDate() - 6);
  else if (range === "30d") start.setDate(start.getDate() - 29);
  else if (range === "month") start.setDate(1);
  else if (range === "week") start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  else if (range === "year") start.setMonth(0, 1);

  const todayKey = dayKey(now);
  const buckets: RevenueBucket[] = [];
  for (const d = new Date(start); dayKey(d) <= todayKey; d.setDate(d.getDate() + 1)) {
    const key = dayKey(d);
    const row = byKey.get(key);
    const dm = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
    buckets.push({
      key,
      label: dm,
      sub: range === "7d" || range === "week" ? dow[d.getDay()] : undefined,
      title: `${dow[d.getDay()]}, ${dm}/${d.getFullYear()}`,
      revenue: row?.revenue ?? 0,
      grossProfit: row?.grossProfit ?? 0,
      current: key === todayKey,
    });
  }
  return buckets;
}

/** 1/2/2.5/5 × 10^n step so the axis lands on round values. */
function niceScale(max: number, ticks = 4) {
  if (max <= 0) return { top: 1, step: 0.25 };
  const raw = max / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  return { top: step * Math.ceil(max / step), step };
}

export function RevenueChart({
  buckets,
  locale,
  labels,
}: {
  buckets: RevenueBucket[];
  locale: string;
  labels: { revenue: string; grossProfit: string; noData: string };
}) {
  const max = Math.max(0, ...buckets.map((b) => b.revenue));
  const { top, step } = niceScale(max);
  const empty = max <= 0;
  const ticks = empty ? [0] : Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step).reverse();
  // Thin out axis labels when there are many buckets (30 days, full day of hours).
  const labelEvery = buckets.length > 14 ? Math.ceil(buckets.length / 8) : 1;

  return (
    <div className="flex h-full min-h-[260px] flex-col">
      <div className="relative flex flex-1 gap-3">
        {/* y axis */}
        <div className="relative w-14 shrink-0">
          {ticks.map((v) => (
            <span
              key={v}
              className="absolute right-0 -translate-y-1/2 text-[10px] tabular-nums text-slate-400"
              style={{ top: `${(1 - v / top) * 100}%` }}
            >
              {v === 0 ? "0" : formatCompactCurrency(v, locale).replace(" ₫", "")}
            </span>
          ))}
        </div>

        {/* plot */}
        <div className="relative flex-1">
          {ticks.map((v) => (
            <div
              key={v}
              className={cn("absolute inset-x-0 border-t", v === 0 ? "border-border" : "border-dashed border-border")}
              style={{ top: `${(1 - v / top) * 100}%` }}
            />
          ))}
          {empty && (
            <div className="absolute inset-0 grid place-items-center text-sm text-slate-400">{labels.noData}</div>
          )}
          <div className="absolute inset-0 flex items-end gap-1">
            {buckets.map((b) => {
              const pct = b.revenue > 0 ? Math.max(1.5, (b.revenue / top) * 100) : 0;
              return (
                <div
                  key={b.key}
                  tabIndex={b.revenue !== 0 ? 0 : -1}
                  className="group relative flex h-full flex-1 items-end justify-center outline-none"
                >
                  <div
                    className={cn(
                      "w-full max-w-10 rounded-t-[4px] transition-colors",
                      b.current ? "bg-primary-600" : "bg-primary-500/55 group-hover:bg-primary-500/80",
                      pct === 0 && "hidden",
                    )}
                    style={{ height: `${pct}%` }}
                  />
                  {b.revenue !== 0 && (
                    <div
                      className="pointer-events-none absolute z-10 hidden -translate-y-2 whitespace-nowrap rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg group-hover:block group-focus:block"
                      style={{ bottom: `${Math.min(pct, 72)}%` }}
                    >
                      <div className="mb-1 font-semibold">{b.title}</div>
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">{labels.revenue}</span>
                        <span className="font-semibold tabular-nums">{formatCurrency(b.revenue)}</span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-slate-500">{labels.grossProfit}</span>
                        <span className="tabular-nums text-primary-700">{formatCurrency(b.grossProfit)}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* x axis */}
      <div className="mt-2 flex gap-3">
        <div className="w-14 shrink-0" />
        <div className="flex flex-1 gap-1">
          {buckets.map((b, i) => {
            const show = (buckets.length - 1 - i) % labelEvery === 0;
            return (
              <div
                key={b.key}
                className={cn(
                  "flex-1 text-center text-[10px] leading-tight tabular-nums",
                  b.current ? "font-semibold text-slate-600" : "text-slate-400",
                )}
              >
                {show && (
                  <>
                    {b.sub && <div>{b.sub}</div>}
                    <div>{b.label}</div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
