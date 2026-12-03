"use client";

import { useTranslations } from "next-intl";
import { cn, formatCurrency } from "@/lib/utils";

export type OverpayChoice = "change" | "credit";

type Props = {
  /** Amount the customer handed over. */
  paid: number;
  /** Amount above what is due. */
  excess: number;
  choice: OverpayChoice;
  hasCustomer: boolean;
  onChoice: (choice: OverpayChoice) => void;
  variant?: "desktop" | "mobile";
};

/**
 * The customer paid more than the invoice (KiotViet "Tiền thừa trả khách"):
 * give the change back, or — for a saved customer — record the full amount
 * and keep the excess as credit ("Tính vào công nợ").
 */
export function OverpaySummary({ paid, excess, choice, hasCustomer, onChoice, variant = "desktop" }: Props) {
  const t = useTranslations("pos.overpay");
  const mobile = variant === "mobile";
  const effective: OverpayChoice = hasCustomer ? choice : "change";
  return (
    <div className={cn("space-y-2", mobile ? "" : "rounded-lg border border-border bg-surface-2 px-3 py-2")}>
      {/* The mobile sheet already shows the change amount right above. */}
      {mobile ? null : (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-slate-500">{t("title")}</span>
          <span className="font-semibold tabular-nums text-ok">{formatCurrency(excess)}</span>
        </div>
      )}
      {hasCustomer ? (
        <div role="radiogroup" aria-label={t("title")} className="grid grid-cols-2 gap-1.5">
          {(["credit", "change"] as const).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={effective === option}
              onClick={() => onChoice(option)}
              className={cn(
                "rounded-lg border font-medium",
                mobile ? "min-h-11 text-[15px]" : "py-1.5 text-xs",
                effective === option
                  ? "border-primary-600 bg-primary-600 text-white"
                  : "border-border text-slate-600 dark:text-slate-300",
              )}
            >
              {t(option)}
            </button>
          ))}
        </div>
      ) : null}
      <p className="text-xs text-slate-500">
        {t(!hasCustomer ? "walkInHint" : effective === "credit" ? "creditHint" : "changeHint", {
          amount: formatCurrency(excess),
          paid: formatCurrency(paid),
        })}
      </p>
    </div>
  );
}
