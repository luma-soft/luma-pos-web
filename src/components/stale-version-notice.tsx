"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

const ACTION_NOT_FOUND_HEADER = "x-nextjs-action-not-found";

/**
 * After the server is redeployed, pages opened earlier call server actions
 * that no longer exist. Every such call fails, whatever form made it, so this
 * watches responses app-wide and tells the user to reload.
 */
export function StaleVersionNotice() {
  const t = useTranslations("common");
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const originalFetch = window.fetch;
    const patched: typeof window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      if (response.headers.get(ACTION_NOT_FOUND_HEADER) === "1") setStale(true);
      return response;
    };
    window.fetch = patched;
    return () => {
      if (window.fetch === patched) window.fetch = originalFetch;
    };
  }, []);

  if (!stale) return null;
  return (
    <div role="alert" className="fixed left-0 right-(--scroll-lock-gutter) top-3 z-[100] mx-auto flex w-fit max-w-[calc(100%-24px)] items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 shadow-lg">
      <span>{t("staleVersion")}</span>
      <button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white hover:bg-amber-700">
        {t("reloadPage")}
      </button>
    </div>
  );
}
