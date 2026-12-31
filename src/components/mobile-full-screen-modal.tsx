"use client";

import { useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePresence } from "@/components/ios-motion";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { cn } from "@/lib/utils";

const CAPSULE = "inline-flex h-11 max-w-full shrink-0 items-center justify-center rounded-full border border-black/[0.06] bg-surface/90 px-4 text-[17px] text-ios-accent shadow-[0_2px_10px_rgb(0_0_0/0.08)] disabled:text-ios-label-tertiary dark:border-white/10";

/**
 * Phones: iOS `fullScreenCover`. Covers the whole screen from the top edge and
 * keeps its own safe areas; the title is centred between the two capsules.
 * Without `action`, "Đóng" sits on the right like the native `.confirmationAction`.
 */
export function MobileFullScreenModal({
  open = true,
  title,
  closeLabel,
  onClose,
  action,
  children,
}: {
  open?: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  action?: { label: string; disabled?: boolean; onSelect: () => void };
  children: ReactNode;
}) {
  const { mounted, closing } = usePresence(open, 300);
  const surfaceRef = useRef<HTMLElement>(null);
  useModalLayer({ open, onEscape: onClose, lockScroll: true, elementRef: surfaceRef });
  if (!mounted) return null;
  const close = <button type="button" onClick={onClose} data-button-radius="pill" className={CAPSULE}>{closeLabel}</button>;
  return createPortal(
    <section
      ref={surfaceRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className={cn("fixed inset-0 z-[130] flex flex-col bg-canvas lg:hidden", closing ? "ios-sheet-out pointer-events-none" : "ios-sheet-in")}
    >
      <header className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 px-ios-inset pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <div className="justify-self-start">{action && close}</div>
        <h2 className="truncate text-center text-[17px] font-semibold">{title}</h2>
        <div className="justify-self-end">
          {action
            ? <button type="button" onClick={action.onSelect} disabled={action.disabled} data-button-radius="pill" className={cn(CAPSULE, "font-semibold")}>{action.label}</button>
            : close}
        </div>
      </header>
      <div className="min-h-0 flex-1 space-y-ios-section overflow-y-auto overscroll-contain px-ios-inset pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3">
        {children}
      </div>
    </section>,
    document.body,
  );
}
