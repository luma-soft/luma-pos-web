import { getTranslations } from "next-intl/server";
import { History } from "lucide-react";
import type { OrderEditEntry, OrderEditFieldChange, OrderEditLineChange } from "@/lib/data/orders";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";

type Translator = Awaited<ReturnType<typeof getTranslations>>;

const MONEY_FIELDS = new Set(["total", "discount", "shippingFee"]);

function fieldValue(change: OrderEditFieldChange, value: unknown, t: Translator) {
  if (value === null || value === undefined || value === "") return t("orders.editHistory.emptyValue");
  if (MONEY_FIELDS.has(change.field) && Number.isFinite(Number(value))) return formatCurrency(Number(value));
  if (change.field === "paymentStatus" && typeof value === "string") {
    const key = `orders.paymentStatus.${value}`;
    return t.has(key) ? t(key) : value;
  }
  return String(value);
}

const qty = (value: number | null) => value === null ? "—" : formatNumber(value);
const price = (value: number | null) => value === null ? "—" : formatCurrency(value);

function LineChange({ line, t }: { line: OrderEditLineChange; t: Translator }) {
  const qtyChanged = line.kind === "changed" && line.beforeQuantity !== line.afterQuantity;
  const priceChanged = line.kind === "changed" && line.beforeUnitPrice !== line.afterUnitPrice;
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-1.5">
      <span className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        line.kind === "added" && "bg-ok-soft text-ok",
        line.kind === "removed" && "bg-er-soft text-er",
        line.kind === "changed" && "bg-warn-soft text-warn",
      )}>
        {t(`orders.editHistory.kinds.${line.kind}`)}
      </span>
      <span className={cn("min-w-0 font-medium", line.kind === "removed" && "text-slate-500 line-through")}>
        {line.productName}
        {line.unitName && <span className="ml-1 text-xs font-normal text-slate-500">({line.unitName})</span>}
      </span>
      <span className="text-slate-600 tabular-nums dark:text-slate-300">
        {line.kind === "added" && `${t("orders.editHistory.qty")} ${qty(line.afterQuantity)} × ${price(line.afterUnitPrice)}`}
        {line.kind === "removed" && `${t("orders.editHistory.qty")} ${qty(line.beforeQuantity)} × ${price(line.beforeUnitPrice)}`}
        {line.kind === "changed" && [
          qtyChanged && `${t("orders.editHistory.qty")} ${qty(line.beforeQuantity)} → ${qty(line.afterQuantity)}`,
          priceChanged && `${t("orders.editHistory.unitPrice")} ${price(line.beforeUnitPrice)} → ${price(line.afterUnitPrice)}`,
        ].filter(Boolean).join(" · ")}
      </span>
    </li>
  );
}

/** Every saved edit of the document, newest first: who, when, and what changed. */
export async function OrderEditHistory({ entries, variant = "desktop" }: { entries: OrderEditEntry[]; variant?: "desktop" | "mobile" }) {
  if (entries.length === 0) return null;
  const t = await getTranslations();
  const mobile = variant === "mobile";
  return (
    <details className={cn(mobile ? "rounded-[22px] bg-surface p-ios-inset" : "overflow-hidden rounded-lg border border-border")}>
      <summary className={cn(
        "flex cursor-pointer list-none items-center gap-2 font-semibold [&::-webkit-details-marker]:hidden",
        mobile ? "min-h-11 text-[17px] font-bold" : "px-3 py-2 text-sm",
      )}>
        <History className="h-4 w-4 text-slate-500" aria-hidden="true" />
        <span className="flex-1">{t("orders.editHistory.title")}</span>
        <span className="text-xs font-normal text-slate-500">{t("orders.editHistory.count", { count: entries.length })}</span>
      </summary>
      <ol className={cn("divide-y divide-border-soft text-sm", !mobile && "border-t border-border")}>
        {entries.map((entry) => (
          <li key={entry.id} className={cn("space-y-2", mobile ? "py-3" : "px-3 py-3")}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{entry.actorName ?? t("orders.editHistory.unknownActor")}</span>
              <time dateTime={entry.createdAt} className="text-xs text-slate-500">{formatDate(entry.createdAt)}</time>
            </div>
            {entry.fields.length > 0 && (
              <ul className="space-y-0.5 text-slate-600 dark:text-slate-300">
                {entry.fields.map((change) => (
                  <li key={change.field}>
                    <span className="text-slate-500">{t(`orders.editHistory.fields.${change.field}`)}:</span>{" "}
                    <span className="tabular-nums">{fieldValue(change, change.before, t)} → <strong className="font-semibold text-slate-800 dark:text-slate-100">{fieldValue(change, change.after, t)}</strong></span>
                  </li>
                ))}
              </ul>
            )}
            {entry.linesUnknown && <p className="text-xs italic text-slate-500">{t("orders.editHistory.linesUnknown")}</p>}
            {entry.lines.length > 0 && (
              <ul className="divide-y divide-border-soft/60">
                {entry.lines.map((line, index) => <LineChange key={`${line.kind}-${index}`} line={line} t={t} />)}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </details>
  );
}
