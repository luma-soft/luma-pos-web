"use client";

import { useCallback } from "react";
import { updateModalUrlQuery } from "@/lib/modal-url-query";
import { useModalSearchParams } from "@/lib/use-modal-search-params";

/** Shared query key for tabs inside a detail modal/panel. */
export const DETAIL_TAB_PARAM = "detailTab";

/**
 * Tab state owned by the URL so a shared/reloaded link reopens the same tab.
 * The fallback tab is kept out of the URL; changes use history.replaceState
 * (no RSC round trip) and useModalSearchParams picks them up at once.
 */
export function useUrlTab<T extends string>(
  param: string,
  tabs: readonly T[],
  fallback: T,
): [T, (next: T) => void] {
  const searchParams = useModalSearchParams();
  const raw = searchParams.get(param);
  const tab = raw && (tabs as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const setTab = useCallback(
    (next: T) => updateModalUrlQuery({ [param]: next === fallback ? null : next }),
    [param, fallback],
  );
  return [tab, setTab];
}
