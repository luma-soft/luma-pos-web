"use client";

import { useEffect, useState } from "react";

const PHONE_QUERY = "(max-width: 1023px)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** True when iOS-style motion should play (phone layout, motion allowed). */
export function iosMotionEnabled() {
  if (typeof window === "undefined") return false;
  return window.matchMedia(PHONE_QUERY).matches && !window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Keeps a dismissed overlay mounted long enough for its exit animation.
 * Returns whether to render it and whether it is on its way out.
 */
export function usePresence(open: boolean, exitMs: number) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);

  if (open && !mounted) setMounted(true);
  if (open && closing) setClosing(false);
  if (!open && mounted && !closing) {
    if (iosMotionEnabled()) setClosing(true);
    else setMounted(false);
  }

  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => {
      setClosing(false);
      setMounted(false);
    }, exitMs);
    return () => window.clearTimeout(timer);
  }, [closing, exitMs]);

  return { mounted, closing };
}
