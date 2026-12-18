import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { HistoryBackLink } from "@/components/history-back-link";
import { Routes } from "@/lib/routes";
import AppLoading from "../loading";
import { NotificationsLoadingRows, notificationsNavCircle } from "./notifications-mobile";

const fill = "bg-black/[0.08] dark:bg-white/[0.08]";

/**
 * Notifications loading state. Phones: the screen's own navigation bar,
 * segmented control and loading rows (NotificationsMobile), so the loaded
 * screen replaces it in place. Desktop keeps the shared page skeleton.
 */
export default function NotificationsLoading() {
  const t = useTranslations();
  return (
    <>
      <div role="status" aria-label={t("common.loading")} className="min-h-full bg-canvas pb-6 lg:hidden">
        <header className="sticky top-0 z-20 bg-canvas/85 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] backdrop-blur-xl">
          <div className="flex items-center gap-3 px-ios-inset">
            <HistoryBackLink fallbackHref={Routes.More} aria-label={t("common.back")} data-button-radius="pill" className={`${notificationsNavCircle} text-ios-label`}>
              <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden="true" />
            </HistoryBackLink>
            <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold">{t("mobile.notifications.title")}</h1>
            {/* Filter, more and settings buttons. */}
            <div aria-hidden="true" className="flex h-11 shrink-0 items-center gap-1 rounded-full border border-black/[0.06] bg-surface/90 px-1.5 shadow-[0_2px_10px_rgb(0_0_0/0.08)] dark:border-white/10">
              {[0, 1, 2].map((index) => <span key={index} className="grid size-10 place-items-center"><span className={`size-[26px] rounded-full ${fill}`} /></span>)}
            </div>
          </div>
        </header>
        <div className="px-ios-inset pt-2" aria-hidden="true">
          <div className="grid grid-cols-3 rounded-full bg-ios-accent/10 p-1">
            {[0, 1, 2].map((index) => (
              <span key={index} className={`grid min-h-10 place-items-center rounded-full ${index === 0 ? "bg-ios-accent/60" : ""}`}>
                <span className={`h-3 w-16 rounded ${index === 0 ? "bg-white/50" : fill}`} />
              </span>
            ))}
          </div>
        </div>
        <NotificationsLoadingRows label={t("mobile.notifications.loading")} />
      </div>
      <div className="max-lg:hidden"><AppLoading /></div>
    </>
  );
}
