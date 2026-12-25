"use client";

import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/ui/money-input";
import { NumberInput } from "@/components/ui/number-input";
import { Text } from "@/components/ui/text";
import { cn, formatNumber } from "@/lib/utils";

export function PosSummaryAdjustRow({
  label,
  hint,
  hintVisible = false,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  hintVisible?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(150px,184px)] items-start gap-2">
      <Text as="span" variant="muted" className="pt-2.5" text={label} />
      <div className="grid justify-items-end gap-1">
        {children}
        <Text
          as="div"
          variant="muted"
          size="xs"
          aria-hidden={!hintVisible}
          className={cn(
            "h-4 tabular-nums transition-opacity duration-150",
            hintVisible ? "opacity-100" : "opacity-0",
          )}
        >
          {hint ?? "\u00a0"}
        </Text>
      </div>
    </div>
  );
}

type PosStockQuantities = {
  /** Stock in the warehouse now, in base units. */
  onHand: number;
  /** What the invoice being edited gives back when the edit is saved. */
  returned?: number;
  ordered: number;
  reserved: number;
  unit: string;
  /** Number of base units represented by one selected cart unit. */
  unitMultiplier?: number;
};

/** Same lines, wording and order as the iOS line editor. */
export function usePosStockLines() {
  const t = useTranslations("pos.stockTooltip");
  return ({ onHand, returned = 0, ordered, reserved, unit, unitMultiplier = 1 }: PosStockQuantities) => {
    const multiplier = Number.isFinite(unitMultiplier) && unitMultiplier > 0
      ? unitMultiplier
      : 1;
    const amount = (baseQuantity: number) => `${formatNumber(baseQuantity / multiplier)} ${unit}`;
    return [
      t("onHand", { amount: amount(onHand) }),
      ...(returned > 0 ? [t("returned", { amount: amount(returned) })] : []),
      t("ordered", { amount: amount(ordered) }),
      t("reserved", { amount: amount(reserved) }),
    ];
  };
}

export function PosStockQuantityTooltip(quantities: PosStockQuantities) {
  const stockLines = usePosStockLines();

  return (
    <div className="pointer-events-none absolute left-1/2 top-full z-[80] mt-2 min-w-40 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-slate-800 opacity-0 shadow-e2 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 dark:text-slate-100">
      {stockLines(quantities).map((line) => <div key={line}>{line}</div>)}
    </div>
  );
}

export function PosAmountModeInput({
  value,
  mode,
  onValueChange,
  onModeChange,
  className,
}: {
  value: number;
  mode: "vnd" | "pct";
  onValueChange: (value: number) => void;
  onModeChange?: (mode: "vnd" | "pct") => void;
  className?: string;
}) {
  return (
    <div className={cn(
      "grid h-11 w-full max-w-[184px] grid-cols-[1fr_56px] overflow-hidden rounded-lg border border-border bg-surface transition-[border-color] duration-150 focus-within:border-primary-600",
      className,
    )}>
      {mode === "pct" ? (
        <NumberInput
          min={0}
          max={100}
          value={value}
          onChange={(nextValue) => onValueChange(nextValue ?? 0)}
          placeholder="0"
          thousandSeparator={false}
          className="h-full min-h-11 min-w-11 rounded-none border-0 bg-transparent px-3 text-right text-base tabular-nums outline-none lg:text-sm focus:border-transparent focus-visible:border-transparent focus:ring-0 lg:min-h-0"
        />
      ) : (
        <MoneyInput
          value={value || ""}
          onChange={(nextValue) => onValueChange(nextValue ?? 0)}
          placeholder="0"
          className="no-spinner h-full min-h-11 min-w-11 border-0 bg-transparent px-3 text-right text-base tabular-nums outline-none lg:text-sm focus:border-transparent focus-visible:border-transparent lg:min-h-0"
        />
      )}
      {onModeChange ? (
        <Button
          type="button"
          onClick={() => onModeChange(mode === "vnd" ? "pct" : "vnd")}
          variant="ghost"
          size="default"
          className="h-full min-h-11 min-w-11 rounded-none border-l border-border text-sm font-semibold text-slate-600 hover:bg-primary-50 hover:text-primary-700 dark:hover:bg-primary-950/30 lg:min-h-0 lg:min-w-0"
        >
          {mode === "vnd" ? "đ" : "%"}
          <ChevronDown className="h-3 w-3 text-slate-400" />
        </Button>
      ) : (
        <Text as="span" variant="muted" weight="semibold" className="grid place-items-center border-l border-border text-sm">
          {mode === "vnd" ? "đ" : "%"}
        </Text>
      )}
    </div>
  );
}
