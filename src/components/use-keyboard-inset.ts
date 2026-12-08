"use client";

import { useEffect, useState } from "react";

export type KeyboardFrame = {
  /** Height of the software keyboard over the layout viewport (0 when closed). */
  inset: number;
  /** Height of the visual viewport that stays visible above the keyboard. */
  visibleHeight: number;
};

/**
 * Tracks the iOS software keyboard. Safari keeps `position: fixed` surfaces on
 * the layout viewport, so bars and sheets that must sit on the keyboard (like
 * SwiftUI's safeAreaInset) offset themselves by `inset` and cap their height
 * at `visibleHeight`.
 */
export function useKeyboardFrame(): KeyboardFrame {
  const [frame, setFrame] = useState<KeyboardFrame>({ inset: 0, visibleHeight: 0 });
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const covered = Math.round(window.innerHeight - viewport.height - viewport.offsetTop);
      // Ignore browser chrome shifts; only a substantial loss is the keyboard.
      const inset = covered >= 100 ? covered : 0;
      const visibleHeight = Math.round(viewport.height);
      setFrame((current) =>
        current.inset === inset && current.visibleHeight === visibleHeight ? current : { inset, visibleHeight },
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

/** Height of the iOS software keyboard over the layout viewport (0 when closed). */
export function useKeyboardInset() {
  return useKeyboardFrame().inset;
}
