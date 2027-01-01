"use client";

import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { HistoryBackLink } from "@/components/history-back-link";
import { cn } from "@/lib/utils";

/** Round back button in the top bar of a pushed phone screen. */
export function MobileBackButton({ fallbackHref, className }: { fallbackHref: string; className?: string }) {
  const t = useTranslations();
  return (
    <HistoryBackLink
      fallbackHref={fallbackHref}
      aria-label={t("common.back")}
      data-button-radius="pill"
      className={cn("grid size-11 shrink-0 place-items-center rounded-full border border-black/[0.06] bg-surface/90 text-ios-label shadow-[0_2px_10px_rgb(0_0_0/0.08)] dark:border-white/10", className)}
    >
      <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden="true" />
    </HistoryBackLink>
  );
}

/**
 * Back button for the public price pages, which have no app header. Only in
 * the web app opened from the Home Screen: a browser has its own, and
 * customers open these pages there.
 */
export function InstalledAppBackBar({ fallbackHref }: { fallbackHref: string }) {
  return (
    <div className="pointer-events-none sticky top-[calc(env(safe-area-inset-top)+0.5rem)] z-30 mb-3 hidden lg:hidden! print:hidden [@media(display-mode:standalone)]:flex">
      <MobileBackButton fallbackHref={fallbackHref} className="pointer-events-auto" />
    </div>
  );
}
