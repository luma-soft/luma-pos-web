import { PartnerDetailLink } from "@/components/partner-detail-link";
import { FitText } from "@/components/fit-text";
import { Text } from "@/components/ui/text";
import { MobileCardHeader } from "@/components/mobile-ui";
import Link from "next/link";
import { cn, formatCurrency } from "@/lib/utils";
import type { DashboardData } from "@/lib/data/dashboard";

/** Shared by the dashboard page and the offline Overview (src/app/offline). */
export type DashboardDebtRow = {
  id: string;
  name: string;
  currentDebt: string | number;
  detail: string | null;
  detailTone?: "danger" | "muted";
};

type Translate = (key: string, values?: Record<string, string | number>) => string;

export function dashboardDebtRows(data: DashboardData, t: Translate) {
  const debtorRows: DashboardDebtRow[] = data.topDebtors.map((customer) => {
    const debt = Number(customer.currentDebt);
    const limit = Number(customer.debtLimit ?? 0);
    const percentage = limit > 0 ? Math.round((debt / limit) * 100) : null;
    return {
      ...customer,
      detail: percentage != null
        ? t("dashboard.pctOfLimit", { pct: percentage })
        : contactLine(customer.phone, customer.address),
      detailTone: percentage != null && percentage > 85 ? "danger" : "muted",
    };
  });
  const supplierRows: DashboardDebtRow[] = data.topSuppliers.map((supplier) => ({
    ...supplier,
    detail: contactLine(supplier.phone, supplier.address),
  }));
  return { debtorRows, supplierRows };
}

export function DashboardDebtCard({
  kind,
  title,
  href,
  linkLabel,
  totalLabel,
  rows,
  total,
  mobile = false,
}: {
  kind: "customer" | "supplier";
  title: string;
  href: string;
  linkLabel: string;
  totalLabel: string;
  rows: DashboardDebtRow[];
  total: number;
  /** Native DashboardTopDebtorsView/TopSuppliersView presentation for phones. */
  mobile?: boolean;
}) {
  const list = (
    <div className={cn("divide-y", mobile ? "divide-border" : "divide-border-soft")}>
      {rows.slice(0, 5).map((row) => {
        const initials = row.name.split(" ").map((word) => word[0]).slice(-2).join("").toUpperCase();
        return (
          <div key={row.id} className={cn("flex items-center", mobile ? "gap-2.5 py-[9px]" : "gap-3 py-2.5")}>
            <div className={cn(
              "grid h-9 w-9 shrink-0 place-items-center rounded-full font-bold",
              mobile
                ? "bg-primary-600/12 text-[11px] text-primary-600"
                : "bg-primary-50 text-[11px] text-primary-700 dark:bg-primary-950/50 dark:text-primary-400",
            )}>
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <PartnerDetailLink
                kind={kind}
                partnerId={row.id}
                name={row.name}
                openInCurrentTab
                className={mobile
                  ? "-my-3 block truncate py-3 text-[15px] font-semibold leading-5 text-ios-accent"
                  : "block whitespace-normal break-words text-[13px] font-semibold"}
              />
              {row.detail && (
                <div className={cn(
                  "line-clamp-2 break-words",
                  mobile ? "mt-0.5 text-[12px]" : "text-xs",
                  row.detailTone === "danger" ? (mobile ? "text-ios-red" : "text-er") : (mobile ? "text-ios-label-secondary" : "text-slate-400"),
                )}>
                  {row.detail}
                </div>
              )}
            </div>
            <FitText className={cn(
              "block max-w-[45%] shrink-0 truncate text-right font-bold tabular-nums",
              mobile ? "text-[12px] font-semibold" : "text-[13px]",
              kind === "customer" ? (mobile ? "text-ios-red" : "text-er") : (mobile ? "text-ios-orange" : "text-warn"),
            )} minScale={0.75}>
              {formatCurrency(Number(row.currentDebt))}
            </FitText>
          </div>
        );
      })}
    </div>
  );

  if (mobile) {
    return (
      <section className="rounded-2xl bg-surface p-3.5">
        <MobileCardHeader title={title} href={href} linkLabel={linkLabel} />
        <div className="mt-1">{list}</div>
        <div className="mt-2.5 flex justify-between gap-3 border-t border-border pt-3.5 text-[15px]">
          <span className="text-ios-label-secondary">{totalLabel}</span>
          <b className="font-semibold tabular-nums">{formatCurrency(total)}</b>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-card border border-border bg-surface">
      <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-3 sm:px-5">
        <Text as="h2" weight="bold" className="min-w-0" text={title} />
        <Link href={href} className="shrink-0 text-xs font-medium text-primary-600 hover:underline">
          {linkLabel}
        </Link>
      </div>
      <div className="px-3 py-1 sm:p-4">
        {list}
        <div className="mt-2 flex justify-between gap-3 border-t border-border pt-3 text-sm">
          <Text as="span" variant="muted" text={totalLabel} />
          <b className="tabular-nums">{formatCurrency(total)}</b>
        </div>
      </div>
    </section>
  );
}

export function contactLine(phone?: string | null, address?: string | null) {
  const contact = [phone, address]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value));
  return contact.length > 0 ? contact.join(" · ") : null;
}

/** NativeDashboardFormatting.compactMetricMoney: "163M ₫", "1,2B ₫", "950 ₫". */
export function formatCompactCurrency(value: number, locale: string) {
  const magnitude = Math.abs(value);
  const numberLocale = locale === "en" ? "en-US" : "vi-VN";
  const [divisor, suffix] = magnitude >= 999_950_000 ? [1_000_000_000, "B"]
    : magnitude >= 999_950 ? [1_000_000, "M"]
    : magnitude >= 1_000 ? [1_000, "K"]
    : [1, ""];
  const scaled = value / divisor;
  const digits = new Intl.NumberFormat(numberLocale, {
    maximumFractionDigits: divisor > 1 && Math.abs(scaled) < 10 ? 1 : 0,
    minimumFractionDigits: 0,
  }).format(scaled);
  return `${digits}${suffix} ₫`;
}

