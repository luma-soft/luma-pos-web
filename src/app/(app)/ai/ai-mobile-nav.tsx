"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronLeft, Sparkles } from "lucide-react";
import { useHideMobileTabBar } from "@/components/mobile-tabbar-visibility";

/**
 * Phones: the pushed iOS "AI Assistant" screen's navigation bar — back circle,
 * centred title and the "Live insights" label. Hides the tab bar like a push.
 */
export function AiMobileNav() {
  const t = useTranslations();
  const router = useRouter();
  useHideMobileTabBar();
  return (
    <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 bg-surface px-ios-inset pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] lg:hidden">
      <button
        type="button"
        onClick={() => router.back()}
        aria-label={t("common.back")}
        data-button-radius="pill"
        className="grid size-11 place-items-center justify-self-start rounded-full border border-black/[0.06] bg-surface/90 text-ios-label shadow-[0_2px_10px_rgb(0_0_0/0.08)] dark:border-white/10"
      >
        <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden="true" />
      </button>
      <h1 className="truncate text-center text-[17px] font-semibold">{t("ai.mobile.title")}</h1>
      <span className="inline-flex items-center gap-1 justify-self-end text-[12px] font-semibold text-ios-accent">
        <Sparkles className="size-3.5" aria-hidden="true" />
        {t("ai.mobile.liveInsights")}
      </span>
    </div>
  );
}
