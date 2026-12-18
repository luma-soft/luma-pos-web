import { useTranslations } from "next-intl";
import AppLoading from "../loading";
import { REPORTS_MAIN_CLASS, ReportsHeader } from "./reports-header";
import { ReportsBodySkeleton } from "./reports-skeleton";

const fill = "bg-black/[0.08] dark:bg-white/[0.08]";

/**
 * Reports loading state. Phones: the real reports header (back, title, tabs)
 * with placeholders for the period and the filter button, then the skeleton
 * of the tab being opened. Desktop keeps the shared page skeleton.
 */
export default function ReportsLoading() {
  const t = useTranslations();
  return (
    <>
      <div role="status" aria-label={t("common.loading")} aria-busy="true" className="min-h-full bg-canvas lg:hidden">
        <ReportsHeader
          title={t("reports.title")}
          backLabel={t("common.back")}
          periodLabel={<span aria-hidden="true" className={`inline-block h-[0.72em] w-20 rounded-[4px] align-middle ${fill}`} />}
          mobileFilter={<span aria-hidden="true" className="size-11 rounded-full border border-black/[0.06] bg-surface/90 shadow-[0_2px_10px_rgb(0_0_0/0.08)]" />}
          desktopActions={null}
        />
        <main className={REPORTS_MAIN_CLASS}><ReportsBodySkeleton /></main>
      </div>
      <div className="max-lg:hidden"><AppLoading /></div>
    </>
  );
}
