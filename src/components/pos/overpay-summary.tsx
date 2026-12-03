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
 * give the change back, or — for a saved customer only — record the full
 * amount and keep the excess as credit ("Tính vào công nợ"). A walk-in sale
 * has no balance to credit, so it only shows the change amount.
 */
export function OverpaySummary({ excess, choice, hasCustomer, onChoice, variant = "desktop" }: Props) {
  const t = useTranslations("pos.overpay");
  const mobile = variant === "mobile";
  const effective: OverpayChoice = hasCustomer ? choice : "change";

  if (mobile) {
    // The mobile sheet already shows the change amount right above.
    if (!hasCustomer) return null;
    return (
      <div role="radiogroup" aria-label={t("title")} className="grid grid-cols-2 gap-1.5">
        {(["change", "credit"] as const).map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={effective === option}
            onClick={() => onChoice(option)}
            className={cn(
              "min-h-11 rounded-lg border text-[15px] font-medium",
              effective === option
                ? "border-primary-600 bg-primary-600 text-white"
                : "border-border text-slate-600 dark:text-slate-300",
            )}
          >
            {t(option)}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-500">{t("title")}</span>
        <span className="font-semibold tabular-nums text-ok">{formatCurrency(excess)}</span>
      </div>
      {hasCustomer ? (
        <div role="radiogroup" aria-label={t("title")} className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs">
          {(["change", "credit"] as const).map((option) => {
            const active = effective === option;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChoice(option)}
                className={cn(
                  "flex items-center gap-1.5 rounded py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-primary-600/40",
                  active ? "font-medium text-slate-900 dark:text-slate-100" : "text-slate-500",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "grid size-3.5 place-items-center rounded-full border",
                    active ? "border-primary-600" : "border-slate-300 dark:border-slate-600",
                  )}
                >
                  {active ? <span className="size-1.5 rounded-full bg-primary-600" /> : null}
                </span>
                {t(option)}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
