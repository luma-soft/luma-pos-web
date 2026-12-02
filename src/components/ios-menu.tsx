"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { usePresence } from "@/components/ios-motion";
import { useModalLayer } from "@/components/ui/use-modal-layer";

const MENU_WIDTH = 254;
const EDGE = 12;
const GAP = 8;

/**
 * UIMenu (iOS 26) attached to a toolbar button: a translucent rounded panel that
 * blooms out of its button, 44pt rows with the icon leading, groups separated by
 * a wide gap line. Taps outside dismiss it without dimming the screen. Rows are
 * the screen's own action buttons, restyled by `.ios-menu-rows` in globals.css;
 * a row marked `data-menu-action` dismisses the menu when chosen.
 */
export function IosMenuPopover({
  anchorRef,
  open,
  onClose,
  label,
  children,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const { mounted, closing } = usePresence(open, 180);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties | null>(null);
  useModalLayer({ open, onEscape: onClose, elementRef: surfaceRef });

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const menu = surfaceRef.current;
      if (!anchor || !menu) return;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const width = Math.min(MENU_WIDTH, viewportWidth - EDGE * 2);
      const height = menu.scrollHeight;
      const alignRight = anchor.left + anchor.width / 2 > viewportWidth / 2;
      const below = viewportHeight - anchor.bottom - GAP - EDGE;
      const above = anchor.top - GAP - EDGE;
      const openUp = height > below && above > below;
      const horizontal = alignRight
        ? { right: Math.max(EDGE, viewportWidth - anchor.right) }
        : { left: Math.max(EDGE, anchor.left) };
      setStyle({
        position: "fixed",
        width,
        maxHeight: Math.max(120, openUp ? above : below),
        ...horizontal,
        ...(openUp ? { bottom: viewportHeight - anchor.top + GAP } : { top: anchor.bottom + GAP }),
        transformOrigin: `${openUp ? "bottom" : "top"} ${alignRight ? "right" : "left"}`,
      });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, anchorRef]);

  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[120] lg:hidden" onClick={onClose}>
      <div
        ref={surfaceRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        style={style ?? { position: "fixed", top: 0, right: EDGE, width: MENU_WIDTH, visibility: "hidden" }}
        onClick={(event) => {
          event.stopPropagation();
          if ((event.target as HTMLElement).closest("[data-menu-action]")) onClose();
        }}
        className={cn(
          "overflow-y-auto overscroll-contain rounded-[24px] py-1.5 font-ios shadow-[0_12px_48px_rgb(0_0_0/0.2),0_0_0_0.5px_rgb(0_0_0/0.06)] dark:shadow-[0_12px_48px_rgb(0_0_0/0.6),0_0_0_0.5px_rgb(255_255_255/0.1)]",
          style && (closing ? "ios-menu-out" : "ios-menu-in"),
        )}
      >
        {/* Glass lives on its own layer: a backdrop-filter on the panel itself
            would trap the fixed confirm dialogs that some actions open. */}
        <div className="pointer-events-none absolute inset-0 -z-10 rounded-[24px] bg-surface/82 backdrop-blur-2xl backdrop-saturate-150 dark:bg-[#2C2C2E]/85" aria-hidden="true" />
        <div className="ios-menu-rows relative">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
