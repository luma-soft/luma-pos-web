"use client";

import { useEffect, useState } from "react";
import { readKeyboardFrame, type KeyboardFrame } from "@/lib/keyboard-frame";

const CLOSED: KeyboardFrame = { open: false, inset: 0, height: 0, visibleHeight: 0 };

/**
 * Tracks the iOS software keyboard, for surfaces that size themselves around it
 * (mark those with `data-keyboard-aware`). Everything else is handled by
 * KeyboardAvoider and the `--keyboard-inset` / `--mobile-bar-bottom` variables.
 */
export function useKeyboardFrame(): KeyboardFrame {
  const [frame, setFrame] = useState<KeyboardFrame>(CLOSED);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const next = readKeyboardFrame(viewport);
      setFrame((current) =>
        current.open === next.open && current.inset === next.inset && current.visibleHeight === next.visibleHeight ? current : next,
      );
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return frame;
}
