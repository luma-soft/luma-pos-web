"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button-variants";
import { Routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

/** Day totals or single documents, with the book's Excel file and print page for the days shown. */
export function RevenueViewSwitch({ view, from, to }: { view: "days" | "documents"; from: string; to: string }) {
  const t = useTranslations("accounting.dailyBook");
  const searchParams = useSearchParams();
  const href = (next: "days" | "documents") => {
    const params = new URLSearchParams({ tab: "revenue", view: next });
    for (const key of ["period", "from", "to"]) {
      const value = searchParams.get(key);
      if (value) params.set(key, value);
    }
    return `${Routes.Accounting}?${params}`;
  };
  const days = `period=custom&from=${from}&to=${to}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label={t("view")} className="inline-flex rounded-xl border border-border bg-surface p-1">
        {(["days", "documents"] as const).map((key) => (
          <Link key={key} href={href(key)} aria-current={view === key ? "page" : undefined} className={cn("rounded-lg px-4 py-1.5 text-sm font-semibold", view === key ? "bg-primary-700 text-white" : "text-slate-600 hover:bg-surface-2")}>
            {t(key === "days" ? "byDay" : "byDocument")}
          </Link>
        ))}
      </nav>
      {view === "days" && (
        <div className="flex gap-2">
          <a href={`${Routes.Accounting}/revenue-book/export?${days}`} download className={buttonVariants({ variant: "outline" })}><Download aria-hidden="true" />{t("excel")}</a>
          <Link href={`${Routes.Accounting}/revenue-book/print?${days}`} className={buttonVariants({ variant: "outline" })}><Printer aria-hidden="true" />{t("print")}</Link>
        </div>
      )}
    </div>
  );
}
