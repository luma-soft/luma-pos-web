"use client";

import { Suspense, useEffect, useState, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { Loader2, RefreshCw, WifiOff } from "lucide-react";
import { PosClient } from "@/app/(pos)/pos/pos-client";
import { AppDataSyncProvider } from "@/components/app-data-sync-provider";
import { ProductCatalogProvider } from "@/components/product-catalog-provider";
import { TenantClientScopeProvider } from "@/components/tenant-client-scope";
import { Button } from "@/components/ui/button";
import { readLastPosBootSnapshot, type PosBootSnapshot } from "@/lib/offline/pos-boot-snapshot";
import { parseProductSort } from "@/lib/product-sort-policy";
import { Routes } from "@/lib/routes";

type PosBootProps = Omit<ComponentProps<typeof PosClient>, "initialSourceInvoice" | "initialContext" | "createdProductId" | "offlineBoot">;
type ShellState =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; snapshot: PosBootSnapshot<PosBootProps> };

function formatSavedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`;
}

function reconnect() {
  window.location.assign(Routes.POS);
}

export function PosOfflineShell() {
  const t = useTranslations();
  const [state, setState] = useState<ShellState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    readLastPosBootSnapshot<PosBootProps>()
      .then((snapshot) => { if (!cancelled) setState(snapshot ? { status: "ready", snapshot } : { status: "missing" }); })
      .catch(() => { if (!cancelled) setState({ status: "missing" }); });
    return () => { cancelled = true; };
  }, []);

  if (state.status === "loading") {
    return (
      <main className="grid min-h-dvh place-items-center bg-canvas p-6 text-center">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          {t("pos.offline.shellLoading")}
        </div>
      </main>
    );
  }

  if (state.status === "missing") {
    return (
      <main className="grid min-h-dvh place-items-center bg-canvas p-6 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <div className="max-w-sm text-center">
          <WifiOff className="mx-auto mb-4 h-10 w-10 text-slate-400" />
          <h1 className="text-xl font-bold">{t("pos.offline.shellMissingTitle")}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{t("pos.offline.shellMissingBody")}</p>
          <Button type="button" className="mt-5" onClick={reconnect}>
            <RefreshCw className="h-4 w-4" />
            {t("pos.offline.shellReconnect")}
          </Button>
        </div>
      </main>
    );
  }

  const { snapshot } = state;
  return (
    <TenantClientScopeProvider scopeId={snapshot.scopeId}>
      <Suspense>
        <AppDataSyncProvider revision={`offline:${snapshot.savedAt}`}>
          <ProductCatalogProvider
            key={snapshot.scopeId}
            userId={snapshot.userId}
            scopeId={snapshot.scopeId}
            initialDefaultSort={parseProductSort(snapshot.initialDefaultSort)}
          >
            <div className="flex h-dvh flex-col overflow-hidden bg-canvas pt-[env(safe-area-inset-top)]">
              <div
                role="status"
                className="flex shrink-0 items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100"
              >
                <WifiOff className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">{t("pos.offline.shellBanner", { time: formatSavedAt(snapshot.savedAt) })}</span>
                <button
                  type="button"
                  onClick={reconnect}
                  className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg px-2 font-semibold hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 dark:hover:bg-amber-900/40"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t("pos.offline.shellReconnect")}
                </button>
              </div>
              <div className="min-h-0 flex-1">
                <PosClient {...snapshot.props} />
              </div>
            </div>
          </ProductCatalogProvider>
        </AppDataSyncProvider>
      </Suspense>
    </TenantClientScopeProvider>
  );
}
