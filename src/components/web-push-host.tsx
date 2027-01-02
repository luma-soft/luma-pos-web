"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { NOTIFICATION_INBOX_CHANGED_EVENT } from "@/lib/notifications/inbox-count";
import { syncWebPush } from "@/lib/notifications/web-push-client";

/**
 * Mounted on every signed-in screen: keeps this device's subscription current
 * and answers public/sw.js, which asks an open app to show what a tapped
 * notification is about instead of loading the whole app again.
 */
export function WebPushHost({ userId }: { userId: string }) {
  const router = useRouter();
  const locale = useLocale();

  useEffect(() => {
    void syncWebPush(userId, locale).catch(() => {});
  }, [userId, locale]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const message = event.data as { type?: string; url?: string } | null;
      if (message?.type === "notification-received") {
        window.dispatchEvent(new Event(NOTIFICATION_INBOX_CHANGED_EVENT));
      } else if (message?.type === "open-notification" && message.url?.startsWith("/")) {
        event.ports[0]?.postMessage("opened");
        router.push(message.url);
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    // Messages sent before this listener existed wait until now.
    navigator.serviceWorker.startMessages();
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  return null;
}
