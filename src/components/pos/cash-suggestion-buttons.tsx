"use client";

import { useTranslations } from "next-intl";
import { cashSuggestions } from "@/lib/pos/cash-suggestions";
import { cn, formatNumber } from "@/lib/utils";

/** One tap for the exact amount or the notes a customer usually hands over. */
export function CashSuggestionButtons({ exact, value, onPick, className, buttonClassName }: {
  exact: number;
  value: number;
  onPick: (amount: number) => void;
  className?: string;
  buttonClassName: (selected: boolean) => string;
}) {
  const t = useTranslations("mobile.checkout");
  if (!(exact > 0)) return null;
  return (
    <div className={cn("flex gap-2", className)}>
      {[exact, ...cashSuggestions(exact)].map((amount) => (
        <button
          key={amount}
          type="button"
          aria-pressed={value === amount}
          onClick={() => {
            // The amount field keeps what is being typed until it loses focus.
            if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
            onPick(amount);
          }}
          className={cn("min-w-0 flex-1 truncate tabular-nums", buttonClassName(value === amount))}
        >
          {amount === exact ? t("exactAmount") : formatNumber(amount)}
        </button>
      ))}
    </div>
  );
}
