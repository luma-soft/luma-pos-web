import { useTranslations } from "next-intl";
import type { TaxDeclarationState } from "@/lib/data/tax-declarations";
import { cn } from "@/lib/utils";

const TONES: Record<TaxDeclarationState, string> = {
  running: "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
  not_due: "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
  to_prepare: "bg-warn/10 text-warn",
  ready: "bg-primary-50 text-primary-700 dark:bg-white/10 dark:text-primary-300",
  rejected: "bg-er/10 text-er",
  filed: "bg-ok/10 text-ok",
};

export function DeclarationState({ state, overdue }: { state: TaxDeclarationState; overdue: boolean }) {
  const t = useTranslations("taxDeclarations");
  return (
    <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold", overdue ? "bg-er/10 text-er" : TONES[state])}>
      {t(`state.${state}`)}{overdue && ` · ${t("overdue")}`}
    </span>
  );
}
