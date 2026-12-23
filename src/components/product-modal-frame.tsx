"use client";

import {
  createContext,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { DetailCloseContext } from "@/components/mobile-detail-nav";
import { iosMotionEnabled } from "@/components/ios-motion";
import { claimPendingPush, isRouteScreen, popUnderlay, pushUnderlay } from "@/components/mobile-push-stack";

type ProductModalNavigation = "back" | "push" | "replace";
const ProductModalDismissContext = createContext<(() => void) | null>(null);
const ProductModalCloseContext = createContext<(() => void) | null>(null);

export function useDismissProductModalAfterSave() {
  return useContext(ProductModalDismissContext);
}

/** Closes the enclosing product modal the same way its close button does
 * (history back for intercepted routes, so the list keeps its filters). */
export function useCloseProductModal() {
  return useContext(ProductModalCloseContext);
}

function focusableElements(dialog: HTMLElement) {
  return Array.from(dialog.querySelectorAll<HTMLElement>(
    'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
  )).filter((element) => element.getClientRects().length > 0);
}

export function ProductModalFrame({
  labelledBy,
  children,
  closeHref,
  closeNavigation = closeHref ? "replace" : "back",
  closeOnBackdrop = false,
  presentation = "sheet",
  className,
}: {
  labelledBy: string;
  children: ReactNode;
  closeHref?: string;
  closeNavigation?: ProductModalNavigation;
  closeOnBackdrop?: boolean;
  /**
   * Phones: "sheet" slides up like a fullScreenCover (create/edit forms);
   * "push" slides in from the right like a navigation push (product detail).
   */
  presentation?: "sheet" | "push";
  className?: string;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [dismissed, setDismissed] = useState(false);
  const dismiss = useCallback(() => setDismissed(true), []);
  const navigateClose = useCallback(() => {
    dismiss();
    if (closeNavigation === "back") router.back();
    else if (closeHref && closeNavigation === "push") router.push(closeHref);
    else if (closeHref) router.replace(closeHref);
  }, [closeHref, closeNavigation, dismiss, router]);

  // Push presentation: slide in (or take over the list's placeholder push), keep
  // the screen underneath aside, and slide out before closing.
  const ownerRef = useRef({});
  const enteredRef = useRef(false);
  const leavingRef = useRef(false);
  const push = presentation === "push";
  useLayoutEffect(() => {
    if (!push) return;
    const dialog = dialogRef.current;
    if (enteredRef.current) {
      pushUnderlay(ownerRef.current, dialog);
      return;
    }
    enteredRef.current = true;
    if (claimPendingPush(ownerRef.current)) return;
    pushUnderlay(ownerRef.current, dialog);
    if (!isRouteScreen(dialog)) dialog?.classList.add("ios-push-in");
  }, [push]);
  useEffect(() => {
    if (!push) return;
    const owner = ownerRef.current;
    return () => popUnderlay(owner);
  }, [push]);
  const close = useCallback(() => {
    const dialog = dialogRef.current;
    if (!push || !dialog || !iosMotionEnabled()) {
      navigateClose();
      return;
    }
    if (leavingRef.current) return;
    leavingRef.current = true;
    popUnderlay(ownerRef.current);
    dialog.classList.remove("ios-push-in");
    dialog.classList.add("ios-push-out", "pointer-events-none");
    window.setTimeout(navigateClose, 300);
  }, [navigateClose, push]);

  const layer = useModalLayer({ open: !dismissed, onEscape: close, lockScroll: true, elementRef: dialogRef });

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const dialog = dialogRef.current;
    dialog?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Tab" || !dialog || !layer.isTop()) return;
      const elements = focusableElements(dialog);
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
      } else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      previous?.focus({ preventScroll: true });
    };
  }, [layer]);

  function onBackdropMouseDown(event: ReactMouseEvent<HTMLDivElement>) {
    if (closeOnBackdrop && event.target === event.currentTarget) close();
  }

  if (dismissed) return null;

  return (
    <ProductModalDismissContext.Provider value={dismiss}>
      <ProductModalCloseContext.Provider value={close}>
      <DetailCloseContext.Provider value={push ? close : null}>
      <div
        className={cn(
          "fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] lg:items-center lg:p-5",
          push ? "max-lg:bg-transparent max-lg:backdrop-blur-none" : "ios-fade-in",
        )}
        onMouseDown={onBackdropMouseDown}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          data-scroll-lock
          aria-labelledby={labelledBy}
          tabIndex={-1}
          className={cn(
            !push && "ios-sheet-in",
            "flex h-dvh w-full max-w-[1600px] flex-col overflow-hidden bg-surface pt-[env(safe-area-inset-top)] shadow-2xl outline-none lg:h-[min(92dvh,920px)] lg:rounded-2xl lg:pt-0",
            className,
          )}
          onMouseDown={(event) => event.stopPropagation()}
        >
          {children}
        </div>
      </div>
      </DetailCloseContext.Provider>
      </ProductModalCloseContext.Provider>
    </ProductModalDismissContext.Provider>
  );
}
