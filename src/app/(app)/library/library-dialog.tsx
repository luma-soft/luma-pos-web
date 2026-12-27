"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { lockBodyScroll } from "@/lib/modal-layer";
import { useModalLayer } from "@/components/ui/use-modal-layer";

/** The native modal top layer provides inert background and keyboard focus containment. */
export function LibraryDialog({
  title,
  description,
  children,
  footer,
  busy = false,
  keepOpen = false,
  wide = false,
  fixedHeight = false,
  placement = "center",
  phoneViewer = false,
  onClose,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  busy?: boolean;
  /** Unsaved text inside: only the close button closes, not Escape or a click outside. */
  keepOpen?: boolean;
  /** "viewer" takes most of the screen width, for reading a file. */
  wide?: boolean | "viewer";
  /** Preview panes own desktop scrolling inside a stable viewport-sized frame. */
  fixedHeight?: boolean;
  placement?: "center" | "drawer";
  /** Phones: full-screen viewer whose children draw their own chrome; black for images. */
  phoneViewer?: false | "image" | "document";
  onClose: () => void;
}) {
  const common = useTranslations("common");
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  useModalLayer({
    onEscape: () => {
      if (!busy && !keepOpen) onClose();
    },
    elementRef: dialogRef,
  });
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const unlockScroll = lockBodyScroll();
    dialog.showModal();
    return () => {
      dialog.close();
      unlockScroll();
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  if (typeof document === "undefined") return null;
  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy && !keepOpen) onClose();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget || busy || keepOpen) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        )
          onClose();
      }}
      className={cn(
        "fixed inset-0 hidden h-dvh max-h-dvh w-full flex-col overflow-hidden border-0 bg-surface p-0 text-foreground shadow-e2 backdrop:bg-slate-950/50 backdrop:backdrop-blur-[2px] open:flex",
        placement === "drawer"
          ? "m-0 ml-auto max-w-[460px]"
          : "m-auto max-w-none sm:max-h-[calc(100dvh-4rem)] sm:max-w-3xl sm:rounded-2xl sm:border sm:border-border",
        placement === "center" && (fixedHeight
          ? "sm:h-[min(800px,calc(100dvh-4rem))]"
          : "sm:h-fit"),
        placement === "center" && wide && (wide === "viewer" ? "sm:max-w-[min(1440px,calc(100vw-4rem))]" : "sm:max-w-5xl"),
        phoneViewer && "max-lg:m-0 max-lg:max-h-none max-lg:h-dvh max-lg:max-w-none max-lg:rounded-none max-lg:border-0",
        phoneViewer === "image" && "max-lg:bg-black max-lg:text-white",
        phoneViewer === "document" && "max-lg:bg-canvas",
      )}
    >
      <header className={cn("flex shrink-0 items-center justify-between gap-4 border-b border-border px-4 py-3 sm:px-6 sm:py-4", phoneViewer && "max-lg:hidden")}>
        <div className="min-w-0">
          <h2
            id={titleId}
            title={title}
            className="max-w-[36ch] truncate text-lg font-bold tracking-tight sm:text-xl"
          >
            {title}
          </h2>
          {description && (
            <p
              id={descriptionId}
              className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400"
            >
              {description}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label={common("close")}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 disabled:opacity-40"
        >
          <X className="h-5 w-5" />
        </button>
      </header>
      <div className={cn(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain",
        placement === "center" && fixedHeight && "sm:overflow-hidden",
        phoneViewer && "max-lg:flex max-lg:flex-col max-lg:overflow-hidden",
      )}>
        {children}
      </div>
      {footer && (
        <footer className={cn("shrink-0 border-t border-border bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4", phoneViewer && "max-lg:hidden")}>
          {footer}
        </footer>
      )}
    </dialog>,
    document.body,
  );
}
