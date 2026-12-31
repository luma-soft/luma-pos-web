import Link from "next/link";
import { useTranslations } from "next-intl";
import { LayoutDashboard } from "lucide-react";
import type { ReactNode } from "react";
import { Routes } from "@/lib/routes";

/** Slim desktop bar in place of the admin sidebar (giống KiotViet), shared with the offline shell. */
export function PosDesktopHeader({ children }: { children?: ReactNode }) {
  const t = useTranslations();
  return (
    <header className="hidden shrink-0 h-[58px] px-4 sm:px-6 lg:flex items-center justify-between bg-surface border-b border-border">
      <Link
        href={Routes.Home}
        className="flex items-center gap-2.5 min-w-0 rounded-lg pr-2 transition hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        aria-label={t("common.appName")}
      >
        <div className="w-7 h-7 rounded-lg grid place-items-center text-white font-extrabold text-sm bg-gradient-to-br from-primary-600 to-primary-400">H</div>
        <span className="font-bold text-sm truncate">{t("common.appName")}</span>
        <span className="text-xs text-slate-400 hidden sm:inline">· {t("nav.pos")}</span>
      </Link>
      <div className="flex min-w-0 items-center gap-3">
        {children}
        <Link
          href={Routes.Dashboard}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-primary-600 px-3 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <LayoutDashboard className="w-4 h-4" />
          <span className="hidden sm:inline">{t("nav.dashboard")}</span>
        </Link>
      </div>
    </header>
  );
}
