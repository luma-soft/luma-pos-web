"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { backAction } from "@/lib/back-navigation";

/**
 * Back button of a pushed phone screen that can be opened from several places
 * (Home cards, the More list, notifications): returns to the page the user
 * came from, else (opened directly, reload) links to `fallbackHref`.
 * Modified clicks keep the plain link behaviour. `data-history-back` lets the
 * offline shell go back in its own history instead.
 */
export function HistoryBackLink({ fallbackHref, onClick, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { fallbackHref: string }) {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Link
      {...props}
      data-history-back
      href={fallbackHref}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const action = backAction(pathname, fallbackHref);
        if (action.kind !== "back") return; // the link itself opens the fallback
        event.preventDefault();
        if (action.steps === 1) router.back();
        else window.history.go(-action.steps);
      }}
    />
  );
}
