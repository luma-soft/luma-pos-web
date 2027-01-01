"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

const COLLAPSE_MS = 6_000;

/** What the floating state has to clear at the bottom of a phone screen. */
const PILL_BOTTOM = {
  tabBar: "bottom-[calc(var(--mobile-tabbar-space)+0.5rem)]",
  /** POS: the checkout bar docked above the tab bar. */
  tabBarAndCheckout: "bottom-[calc(var(--mobile-tabbar-space)+5.5rem)]",
  /** Customers and suppliers: the search bar docked at the bottom. */
  searchBar: "bottom-[calc(env(safe-area-inset-bottom)+5rem)]",
  nothing: "bottom-[calc(env(safe-area-inset-bottom)+1rem)]",
} as const;

export type PillClears = keyof typeof PILL_BOTTOM;

type StatusProps = {
  /** The server answers again. */
  reachable: boolean;
  /** When the data on screen was saved, already formatted. */
  savedAt: string | null;
  /** Sales and payments on this device that still have to be sent. */
  waiting: number;
  onReconnect: () => void;
};

const toneClass = (reachable: boolean) => reachable
  ? "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950 dark:text-emerald-100"
  : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950 dark:text-amber-100";

function StatusText({ reachable, savedAt, waiting }: Pick<StatusProps, "reachable" | "savedAt" | "waiting">) {
  const t = useTranslations("offline");
  const detail = [
    waiting > 0 && t("waiting", { count: waiting }),
    reachable ? t("reachableHint") : savedAt && t("savedAt", { time: savedAt }),
  ].filter(Boolean).join(" · ");
  return (
    <span className="min-w-0 flex-1 text-left leading-4">
      <span className="block truncate text-[13px] font-semibold">{t(reachable ? "reachable" : "disconnected")}</span>
      {detail && <span className="block truncate text-[12px] opacity-75">{detail}</span>}
    </span>
  );
}

function ReconnectButton({ onReconnect }: { onReconnect: () => void }) {
  const t = useTranslations("offline");
  return (
    <button
      type="button"
      onClick={onReconnect}
      data-button-radius="pill"
      className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[13px] font-semibold hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current dark:hover:bg-white/10 lg:min-h-8 lg:px-2 lg:text-xs"
    >
      <RefreshCw className="size-3.5" aria-hidden="true" />
      {t("reconnect")}
    </button>
  );
}

/**
 * Phones: the screens look exactly as they do online, so the connection state
 * floats above the tab bar. It introduces itself, then shrinks to an icon that
 * opens it again; once the server answers it stays open to offer the live app.
 */
export function OfflineStatusPill({ reachable, savedAt, waiting, onReconnect, clears, hidden }: StatusProps & {
  clears: PillClears;
  /** Kept mounted while hidden, so coming back does not introduce it again. */
  hidden: boolean;
}) {
  const t = useTranslations("offline");
  const [opened, setOpened] = useState(true);
  const expanded = opened || reachable;
  useEffect(() => {
    if (!opened) return;
    const timer = window.setTimeout(() => setOpened(false), COLLAPSE_MS);
    return () => window.clearTimeout(timer);
  }, [opened]);
  const Icon = reachable ? Wifi : WifiOff;
  if (hidden) return null;
  return (
    <div
      role="status"
      className={cn(
        "pointer-events-none fixed inset-x-ios-inset z-40 flex justify-end lg:hidden",
        PILL_BOTTOM[clears],
      )}
    >
      {expanded ? (
        <div className={cn("pointer-events-auto flex min-h-12 w-full items-center gap-2.5 rounded-full border pl-4 pr-1 shadow-[0_4px_16px_rgb(0_0_0/0.12)]", toneClass(reachable))}>
          <Icon className="size-[18px] shrink-0" aria-hidden="true" />
          <StatusText reachable={reachable} savedAt={savedAt} waiting={waiting} />
          <ReconnectButton onReconnect={onReconnect} />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpened(true)}
          aria-label={waiting > 0 ? `${t("disconnected")}, ${t("waiting", { count: waiting })}` : t("disconnected")}
          data-button-radius="pill"
          className={cn("pointer-events-auto relative grid size-11 place-items-center rounded-full border shadow-[0_4px_16px_rgb(0_0_0/0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current", toneClass(false))}
        >
          <WifiOff className="size-[18px]" aria-hidden="true" />
          {waiting > 0 && (
            <span aria-hidden="true" className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-ios-orange px-1 text-[11px] font-bold text-white">{waiting}</span>
          )}
        </button>
      )}
    </div>
  );
}

/** Desktop: the same state in the sidebar footer, or in the slim POS bar. */
export function OfflineStatusCard({ reachable, savedAt, waiting, onReconnect, inline = false }: StatusProps & { inline?: boolean }) {
  const Icon = reachable ? Wifi : WifiOff;
  return (
    <div role="status" className={cn("flex gap-2 border", inline ? "items-center rounded-lg py-0.5 pl-3 pr-1" : "flex-col rounded-xl p-2", toneClass(reachable))}>
      <div className={cn("flex min-w-0 items-center gap-2", !inline && "px-1 pt-1")}>
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <StatusText reachable={reachable} savedAt={savedAt} waiting={waiting} />
      </div>
      <ReconnectButton onReconnect={onReconnect} />
    </div>
  );
}
