"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import {
  disableWebPush,
  enableWebPush,
  prepareWebPush,
  sendTestWebPush,
  type WebPushSetup,
} from "@/lib/notifications/web-push-client";

/** Notifications on this device; `state` is null until it is known. */
export function useWebPush(userId: string) {
  const locale = useLocale();
  const [setup, setSetup] = useState<WebPushSetup | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"error" | "test-sent" | "load-error" | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => prepareWebPush().then(
      (next) => { if (active) { setSetup(next); setNotice((current) => current === "load-error" ? null : current); } },
      () => { if (active) setNotice("load-error"); },
    );
    void load();
    // Back from the system settings, where the permission may have changed.
    const onVisible = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; document.removeEventListener("visibilitychange", onVisible); };
  }, []);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try { await work(); } catch { setNotice("error"); } finally { setBusy(false); }
  }

  return {
    state: setup?.state ?? null,
    busy,
    notice,
    toggle: (on: boolean) => run(async () => {
      if (!setup) return;
      if (on) {
        const state = await enableWebPush(setup, userId, locale);
        setSetup({ ...setup, state });
      } else {
        await disableWebPush();
        setSetup({ ...setup, state: "off" });
      }
    }),
    test: () => run(async () => {
      await sendTestWebPush();
      setNotice("test-sent");
    }),
  };
}
