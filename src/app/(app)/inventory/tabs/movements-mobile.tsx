"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, ListFilter, Search, SearchX, XCircle } from "lucide-react";
import { MobileActionSheet } from "@/components/mobile-detail-nav";
import { productLineDisplayName } from "@/lib/products/variant-presentation";
import { cn } from "@/lib/utils";
import type { MovementItem } from "./stock-actions";

const ALL = "all";
const SUPPORTED_TYPES = ["purchase", "sale", "internal_use", "adjust", "return_in", "return_out"];

type Tone = "positive" | "warning" | "critical" | "info" | "neutral";

const TONE_TEXT: Record<Tone, string> = {
  positive: "text-ios-green",
  warning: "text-ios-orange",
  critical: "text-ios-red",
  info: "text-ios-accent",
  neutral: "text-ios-label-tertiary",
};
const TONE_BG: Record<Tone, string> = {
  positive: "bg-ios-green/12",
  warning: "bg-ios-orange/12",
  critical: "bg-ios-red/12",
  info: "bg-ios-accent/12",
  neutral: "bg-black/[0.06]",
};

function typeTone(type: string): Tone {
  if (type === "purchase" || type === "return_in") return "positive";
  if (type === "sale" || type === "return_out") return "critical";
  if (type === "internal_use") return "warning";
  if (type === "adjust") return "info";
  return "neutral";
}

const shortId = (id: string) => (id.length > 8 ? id.slice(0, 8).toUpperCase() : id);
const quantityText = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 4 }).format(value);
const dateText = (raw: string) => {
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};
const fold = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLocaleLowerCase();

/**
 * Phones: iOS NativeInventoryMovementListView ("Biến động" tab). Search by
 * code or product, filter by movement type from a sheet, the entry count and
 * edge-to-edge rows: tinted arrow circle, "{type} - {product}", metadata and
 * the signed quantity.
 */
export function InventoryMovementsMobile({ movements }: { movements: MovementItem[] }) {
  const t = useTranslations("inventory.movementsTab");
  const tInventory = useTranslations("inventory");
  const [query, setQuery] = useState("");
  const [type, setType] = useState(ALL);
  const [pickerOpen, setPickerOpen] = useState(false);
  const typeLabel = (value: string) => (SUPPORTED_TYPES.includes(value) ? t(`types.${value}` as never) : tInventory(`moveTypes.${value}` as never));

  const available = useMemo(() => movements.filter((movement) =>
    SUPPORTED_TYPES.includes(movement.type)
    && movement.id.trim()
    && movement.productName.trim()
    && movement.quantity !== 0
    && !Number.isNaN(new Date(movement.createdAt).getTime())), [movements]);
  const types = useMemo(() => [...new Set(available.map((movement) => movement.type))], [available]);
  const filtered = useMemo(() => {
    const needle = fold(query.trim());
    return available.filter((movement) => {
      if (type !== ALL && movement.type !== type) return false;
      if (!needle) return true;
      const haystack = [movement.id, shortId(movement.id), `${typeLabel(movement.type)} - ${productLineDisplayName(movement)}`];
      return haystack.some((value) => fold(value).includes(needle));
    });
    // typeLabel only depends on the translators, which are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, query, type]);

  if (available.length === 0) {
    return (
      <div className="flex flex-col items-center px-8 py-20 text-center lg:hidden">
        <ArrowLeftRight className="mb-3 size-10 text-ios-label-secondary" strokeWidth={1.8} aria-hidden="true" />
        <p className="text-[20px] font-bold">{tInventory("noMovements")}</p>
        <p className="mt-1.5 text-[15px] text-ios-label-secondary">{t("emptyMessage")}</p>
      </div>
    );
  }

  const filterActive = type !== ALL;
  const box = "h-12 rounded-[14px] border border-ios-stroke/60 bg-surface";

  return (
    <div className="-mx-4 -mt-4 bg-surface sm:-mx-6 lg:hidden" data-mobile-audit="inventory-movements">
      <div className="flex items-center gap-2.5 px-ios-inset pt-3">
        <label className={cn(box, "flex min-w-0 flex-1 items-center gap-2 px-3")}>
          <Search className="size-[18px] shrink-0 text-ios-label-secondary" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchPrompt")}
            aria-label={t("searchPrompt")}
            autoCapitalize="off"
            autoCorrect="off"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ios-label-tertiary [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label={t("clearSearch")} className="grid size-6 shrink-0 place-items-center text-ios-label-tertiary">
              <XCircle className="size-[18px] fill-current stroke-surface" aria-hidden="true" />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          aria-label={t("filterTitle")}
          aria-pressed={filterActive}
          aria-haspopup="dialog"
          className={cn(box, "grid w-12 shrink-0 place-items-center text-ios-accent", filterActive && "bg-ios-accent/10")}
        >
          <ListFilter className="size-[22px]" strokeWidth={filterActive ? 2.6 : 2} aria-hidden="true" />
        </button>
      </div>

      <p className="px-ios-inset pb-2 pt-2.5 text-[12px] font-bold text-ios-label-secondary">{t("entries", { count: filtered.length })}</p>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center px-8 py-12 text-center">
          <SearchX className="mb-3 size-9 text-ios-label-secondary" strokeWidth={1.8} aria-hidden="true" />
          <p className="text-[17px] font-semibold">{t("noMatches")}</p>
        </div>
      ) : (
        <ul className="divide-y divide-ios-stroke/40 border-t border-ios-stroke/40">
          {filtered.map((movement) => {
            const tone = typeTone(movement.type);
            const outgoing = movement.quantity < 0;
            const Arrow = outgoing ? ArrowUpRight : ArrowDownLeft;
            const items = Math.max(1, Math.round(Math.abs(movement.quantity)));
            return (
              <li key={movement.id} className="flex items-center gap-3 px-ios-inset py-ios-row">
                <span className={cn("grid size-[38px] shrink-0 place-items-center rounded-full", TONE_BG[tone], TONE_TEXT[tone])} aria-hidden="true">
                  <Arrow className="size-[18px]" strokeWidth={2.6} />
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="line-clamp-2 block text-[15px] font-semibold leading-5">
                    {typeLabel(movement.type)} - {productLineDisplayName(movement)}
                  </span>
                  <span className="line-clamp-2 block text-[11px] leading-[13px] text-ios-label-secondary">
                    {shortId(movement.id)} · {movement.type.toUpperCase()} · {t("itemCount", { count: items })} · {dateText(movement.createdAt)}
                  </span>
                </span>
                <span className={cn("shrink-0 text-[15px] font-semibold tabular-nums", outgoing ? "text-ios-red" : "text-ios-green")}>
                  {outgoing ? "−" : "+"}{quantityText(Math.abs(movement.quantity))} {movement.baseUnit}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <MobileActionSheet open={pickerOpen} onClose={() => setPickerOpen(false)} title={t("filterTitle")}>
        <div className="overflow-hidden rounded-[14px] bg-surface">
          {[ALL, ...types].map((value) => (
            <button
              key={value}
              type="button"
              data-menu-action
              onClick={() => { setType(value); setPickerOpen(false); }}
              className="flex min-h-12 w-full items-center gap-3 border-b border-ios-stroke/40 px-4 text-left text-[17px] last:border-b-0 active:bg-black/[0.05]"
            >
              <span className="min-w-0 flex-1 truncate">{value === ALL ? t("allTypes") : typeLabel(value)}</span>
              {value === type && <Check className="size-5 shrink-0 text-ios-accent" aria-hidden="true" />}
            </button>
          ))}
        </div>
      </MobileActionSheet>
    </div>
  );
}
