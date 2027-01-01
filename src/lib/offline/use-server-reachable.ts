"use client";

import { useEffect, useState } from "react";

const CHECK_INTERVAL_MS = 20_000;
const CHECK_TIMEOUT_MS = 8_000;

export async function serverAnswers() {
  try {
    const response = await fetch("/api/health/live", { cache: "no-store", signal: AbortSignal.timeout(CHECK_TIMEOUT_MS) });
    return response.ok && ((await response.json()) as { status?: unknown }).status === "ok";
  } catch {
    return false;
  }
}

/** Whether the store's server answers, checked while the page is on screen. */
export function useServerReachable(): boolean {
  const [reachable, setReachable] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      void serverAnswers().then((answers) => { if (alive) setReachable(answers); });
    };
    check();
    const timer = window.setInterval(check, CHECK_INTERVAL_MS);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return reachable;
}
