"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { formatCurrency } from "@/lib/utils";
import type { RevenueStatistics } from "./revenue-overview";
import { useReportFormat } from "../reports/report-format";

const W = 960;
const H = 260;
const PAD = { left: 60, right: 8, top: 12, bottom: 28 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;
const BAND = PLOT_W / 12;
const BAR = 22;
/** Same pair as the revenue trend in Reports: this period teal, the one before blue. */
const COLORS = { current: "#078c87", previous: "#2563eb" };

function niceStep(raw: number) {
  if (raw <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10) * power;
}

/** Column from the baseline with a 4px rounded data end, also below zero. */
function columnPath(x: number, yBase: number, yValue: number) {
  const height = Math.abs(yBase - yValue);
  const r = Math.min(4, height);
  const dir = yValue <= yBase ? 1 : -1;
  return `M${x},${yBase} V${yValue + dir * r} Q${x},${yValue} ${x + r},${yValue} H${x + BAR - r} Q${x + BAR},${yValue} ${x + BAR},${yValue + dir * r} V${yBase} Z`;
}

/** Net revenue per month against the same month of the year before. */
export function RevenueYearChart({ year, months }: { year: number; months: RevenueStatistics["months"] }) {
  const t = useTranslations("accounting.stats");
  const format = useReportFormat();
  const [active, setActive] = useState<number | null>(null);
  const values = months.flatMap((month) => [month.net, month.previousNet]);
  const step = niceStep((Math.max(0, ...values) - Math.min(0, ...values)) / 4 || 1);
  const top = Math.max(step, Math.ceil(Math.max(0, ...values) / step) * step);
  const bottom = Math.floor(Math.min(0, ...values) / step) * step;
  const y = (value: number) => PAD.top + (top - value) / (top - bottom) * PLOT_H;
  const ticks: number[] = [];
  for (let value = bottom; value <= top + step / 2; value += step) ticks.push(value);
  const hovered = active == null ? null : months[active];
  const left = active == null ? 0 : (PAD.left + BAND * (active + 0.5)) / W;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
        {([[year, COLORS.current], [year - 1, COLORS.previous]] as const).map(([label, color]) => (
          <span key={label} className="inline-flex items-center gap-2"><span className="size-2.5 rounded-sm" style={{ backgroundColor: color }} />{t(label === year ? "yearLabel" : "samePeriodYear", { year: String(label) })}</span>
        ))}
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t("chartTitle")} className="block w-full" onPointerLeave={() => setActive(null)}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} className={tick === 0 ? "stroke-slate-300 dark:stroke-white/25" : "stroke-slate-200 dark:stroke-white/10"} strokeWidth="1" />
              <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" fontSize="12" className="fill-slate-500 dark:fill-slate-400">{format.money(tick)}</text>
            </g>
          ))}
          {months.map((month, index) => {
            const center = PAD.left + BAND * (index + 0.5);
            return (
              <g key={month.month} opacity={active == null || active === index ? 1 : 0.55}>
                {month.net !== 0 && <path d={columnPath(center - BAR - 1, y(0), y(month.net))} fill={COLORS.current} />}
                {month.previousNet !== 0 && <path d={columnPath(center + 1, y(0), y(month.previousNet))} fill={COLORS.previous} />}
                <text x={center} y={H - 8} textAnchor="middle" fontSize="12" className="fill-slate-500 dark:fill-slate-400">{t("monthShort", { month: month.month })}</text>
                <rect x={PAD.left + BAND * index} y={PAD.top} width={BAND} height={PLOT_H + PAD.bottom} fill="transparent" tabIndex={0} role="img"
                  aria-label={`${t("monthOf", { month: month.month, year: String(year) })}: ${formatCurrency(month.net)}; ${t("samePeriodYear", { year: String(year - 1) })}: ${formatCurrency(month.previousNet)}`}
                  className="outline-none focus-visible:stroke-primary-500" onPointerMove={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)} />
              </g>
            );
          })}
        </svg>
        {hovered && (
          <div className="pointer-events-none absolute top-2 z-10 min-w-56 whitespace-nowrap rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-lg"
            style={{ left: `${left * 100}%`, transform: `translateX(${left > 0.6 ? "calc(-100% - 28px)" : "28px"})` }}>
            <div className="mb-1 font-bold">{t("monthOf", { month: hovered.month, year: String(year) })}</div>
            {([[year, hovered.net, COLORS.current], [year - 1, hovered.previousNet, COLORS.previous]] as const).map(([label, value, color]) => (
              <div key={label} className="flex items-center justify-between gap-4 py-0.5">
                <span className="inline-flex items-center gap-2 text-slate-500"><span className="h-0.5 w-3" style={{ backgroundColor: color }} />{t(label === year ? "yearLabel" : "samePeriodYear", { year: String(label) })}</span>
                <span className="font-bold tabular-nums">{formatCurrency(value)}</span>
              </div>
            ))}
            <div className="mt-1 border-t border-border pt-1 text-slate-500">{t("documents", { sales: hovered.saleCount, returns: hovered.returnCount })}</div>
          </div>
        )}
      </div>
    </div>
  );
}
