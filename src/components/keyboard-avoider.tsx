"use client";

import { useEffect } from "react";
import { isOpaqueColor, keyboardFieldOf, readKeyboardFrame, revealDelta, type KeyboardFrame } from "@/lib/keyboard-frame";
import { isPhoneLayout } from "@/lib/mobile-keyboard";

/** Room kept above the field (its label) and below it. */
const MARGIN_TOP = 40;
const MARGIN_BOTTOM = 20;
const TAP_SLOP = 10;

type Restore = () => void;

function fixedAncestors(field: Element): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (let node = field.parentElement; node && node !== document.body; node = node.parentElement) {
    // These already follow the keyboard, with everything inside them.
    if (node.hasAttribute("data-keyboard-aware")) return [];
    if (getComputedStyle(node).position === "fixed") found.unshift(node);
  }
  return found;
}

function overrideStyles(element: HTMLElement, styles: Record<string, string>): Restore {
  const previous = Object.keys(styles).map((name) => [name, element.style.getPropertyValue(name), element.style.getPropertyPriority(name)] as const);
  for (const [name, value] of Object.entries(styles)) element.style.setProperty(name, value, "important");
  return () => {
    for (const [name, value, priority] of previous) {
      if (value) element.style.setProperty(name, value, priority);
      else element.style.removeProperty(name);
    }
  };
}

/** Ends a fixed surface at the keyboard, so its header, footer and scrolling content all stay on screen. */
function fitSurface(surface: HTMLElement, field: Element, height: number, visibleHeight: number): Restore[] {
  const rect = surface.getBoundingClientRect();
  if (rect.bottom <= visibleHeight + 1) return [];
  const style = getComputedStyle(surface);
  // Background under the translucent keyboard, instead of the page behind.
  const fill = `0 ${height}px 0 0 ${style.backgroundColor}`;
  const centred = Number.parseFloat(style.top) > 1 && Number.parseFloat(style.bottom) > 1;
  const restores = [overrideStyles(surface, {
    ...(centred
      ? { top: style.translate === "none" && style.transform === "none" ? "12px" : `${visibleHeight / 2}px`, "max-height": `${visibleHeight - 24}px` }
      : {
          bottom: `${height}px`,
          "max-height": rect.top > 1 ? `calc(${visibleHeight}px - env(safe-area-inset-top, 0px) - 8px)` : `${visibleHeight}px`,
          "box-shadow": style.boxShadow === "none" ? fill : `${fill}, ${style.boxShadow}`,
        }),
    "--keyboard-inset": "0px",
    "--keyboard-pan": "0px",
  })];
  const path: HTMLElement[] = [];
  for (let node = field.parentElement; node && node !== surface; node = node.parentElement) path.unshift(node);
  // A sheet sized in dvh inside a full-screen backdrop must shrink with it.
  if (path[0] && !/auto|scroll/.test(style.overflowY) && path[0].getBoundingClientRect().height > surface.clientHeight) {
    restores.push(overrideStyles(path[0], { "max-height": "100%" }));
  }
  // Over a dimmed backdrop, the sheet itself continues under the keyboard.
  const sheet = isOpaqueColor(style.backgroundColor) ? undefined : path.find((node) => isOpaqueColor(getComputedStyle(node).backgroundColor));
  if (sheet && Math.abs(sheet.getBoundingClientRect().bottom - surface.getBoundingClientRect().bottom) < 2) {
    const own = getComputedStyle(sheet);
    const sheetFill = `0 ${height}px 0 0 ${own.backgroundColor}`;
    restores.push(overrideStyles(sheet, { "box-shadow": own.boxShadow === "none" ? sheetFill : `${sheetFill}, ${own.boxShadow}` }));
  }
  return restores;
}

/** Edge of a header or action bar pinned over the content at this height, if any. */
function pinnedEdge(x: number, y: number, field: Element, edge: "top" | "bottom"): number | null {
  for (let node = document.elementFromPoint(x, y); node && node !== document.body; node = node.parentElement) {
    if (node.contains(field)) return null;
    const { position } = getComputedStyle(node);
    if (position === "fixed" || position === "sticky") return node.getBoundingClientRect()[edge];
  }
  return null;
}

/** Returns whether the page itself moved, which also moves its pinned bars. */
function revealField(field: HTMLElement, visibleHeight: number): boolean {
  let pageMoved = false;
  const scrollers: Element[] = [];
  let inFixed = false;
  for (let node = field.parentElement; node && node !== document.body; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (/auto|scroll/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) scrollers.push(node);
    if (style.position === "fixed") { inFixed = true; break; }
  }
  if (!inFixed && document.scrollingElement) scrollers.push(document.scrollingElement);
  for (const scroller of scrollers) {
    const page = scroller === document.scrollingElement;
    const box = scroller.getBoundingClientRect();
    let bandTop = page ? 0 : Math.max(0, box.top);
    let bandBottom = page ? visibleHeight : Math.min(visibleHeight, box.bottom);
    if (bandBottom - bandTop < 24) continue;
    const rect = field.getBoundingClientRect();
    const x = Math.min(Math.max(rect.left + rect.width / 2, 1), window.innerWidth - 1);
    bandTop = Math.max(bandTop, pinnedEdge(x, bandTop + 2, field, "bottom") ?? bandTop);
    bandBottom = Math.min(bandBottom, pinnedEdge(x, bandBottom - 2, field, "top") ?? bandBottom);
    const roomy = bandBottom - bandTop > rect.height + MARGIN_TOP + MARGIN_BOTTOM;
    const delta = revealDelta(rect.top - (roomy ? MARGIN_TOP : 4), rect.bottom + (roomy ? MARGIN_BOTTOM : 4), bandTop, bandBottom);
    if (Math.abs(delta) <= 1) continue;
    scroller.scrollBy({ top: delta, behavior: "instant" });
    pageMoved ||= page;
  }
  return pageMoved;
}

/** Search fields hold names, codes and phone numbers: no autocorrect bubble or auto-caps. */
function preparePlainSearch(field: HTMLElement) {
  if (!(field instanceof HTMLInputElement) || field.type !== "search") return;
  field.setAttribute("autocorrect", "off");
  field.setAttribute("autocapitalize", "none");
  field.spellcheck = false;
  if (!field.enterKeyHint) field.enterKeyHint = "search";
}

/**
 * Makes phones behave like native iOS around the software keyboard: the page
 * never slides under the status bar, sheets and full-screen forms end at the
 * keyboard, bottom bars ride on it and the field being edited stays visible.
 * Does nothing on desktop layouts or while the keyboard is closed.
 */
export function KeyboardAvoider() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    let restores: Restore[] = [];
    let fitted: HTMLElement[] = [];
    let fittedHeight = 0;
    let frameRequest = 0;
    let settleTimer = 0;
    let touch: { x: number; y: number } | null = null;
    let fingersDown = false;
    let lastScroll = 0;
    /** Show the field again on the next pass; never while the user scrolls away from it. */
    let revealWanted = false;
    let lastFocus = 0;

    const restoreSurfaces = () => {
      for (const restore of restores.reverse()) restore();
      restores = [];
      fitted = [];
    };
    const close = () => {
      restoreSurfaces();
      root.style.removeProperty("--keyboard-inset");
      root.style.removeProperty("--keyboard-pan");
      root.removeAttribute("data-keyboard-open");
    };

    // Scrolling the page with the keyboard open first slides the visible part over
    // the layout; pinned bars follow it live.
    const followPan = (frame: KeyboardFrame) => {
      root.style.setProperty("--keyboard-inset", `${frame.inset}px`);
      root.style.setProperty("--keyboard-pan", `${Math.max(0, Math.round(viewport.offsetTop))}px`);
    };
    // Full-screen surfaces and screens that do not scroll have nothing to slide to.
    const pageStays = () => fitted.length > 0
      || document.body.hasAttribute("data-scroll-locked")
      || root.scrollHeight <= root.clientHeight + 1;

    const apply = () => {
      frameRequest = 0;
      const frame = readKeyboardFrame(viewport);
      if (!frame.open || !isPhoneLayout()) {
        // Moving the page under a finger makes Safari drop the tap that closed the keyboard.
        if (!fingersDown && root.hasAttribute("data-keyboard-open")) close();
        return;
      }
      const field = keyboardFieldOf(document.activeElement);
      followPan(frame);
      root.setAttribute("data-keyboard-open", "");
      if (!field) return;
      const surfaces = fixedAncestors(field);
      const sameSurfaces = frame.height === fittedHeight && surfaces.length === fitted.length && surfaces.every((item, index) => item === fitted[index]);
      if (!sameSurfaces) {
        restoreSurfaces();
        for (const surface of surfaces) restores.push(...fitSurface(surface, field, frame.height, frame.visibleHeight));
        fitted = surfaces;
        fittedHeight = frame.height;
      }
      if (fingersDown) return;
      const justFocused = performance.now() - lastFocus < 700;
      // iOS pans the page for focus it starts itself (the keyboard's next/previous arrows).
      if (viewport.offsetTop > 4 && (pageStays() || (justFocused && field.closest("[data-keyboard-aware]")))) {
        window.scrollTo({ left: window.scrollX, top: Math.max(0, window.scrollY - viewport.offsetTop), behavior: "instant" });
        if (justFocused) revealWanted = true;
      }
      if (!revealWanted) return;
      revealWanted = false;
      if (!revealField(field, frame.visibleHeight)) return;
      // Sticky bars settle only once the page has moved; check the field again.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const next = readKeyboardFrame(viewport);
        if (!next.open || fingersDown || document.activeElement !== field) return;
        followPan(next);
        revealField(field, next.visibleHeight);
      }));
    };
    const schedule = () => {
      if (!frameRequest) frameRequest = requestAnimationFrame(apply);
    };
    // Waits for a pan or a drag to end.
    const settle = () => {
      const frame = readKeyboardFrame(viewport);
      if (frame.open && root.hasAttribute("data-keyboard-open")) followPan(frame);
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => {
        if (viewport.offsetTop > 4) schedule();
      }, 120);
    };

    const onTouchStart = (event: TouchEvent) => {
      fingersDown = true;
      const point = event.touches.length === 1 ? event.touches[0] : null;
      // A touch that stops a moving list is not a tap.
      touch = point && event.timeStamp - lastScroll > 80 ? { x: point.clientX, y: point.clientY } : null;
    };
    const onTouchEnd = (event: TouchEvent) => {
      fingersDown = event.touches.length > 0;
      const start = touch;
      touch = null;
      if (root.hasAttribute("data-keyboard-open")) {
        // After the click that follows this touch.
        window.setTimeout(schedule, 60);
        settle();
      }
      const point = event.changedTouches[0];
      if (!start || !point || fingersDown || !isPhoneLayout()) return;
      if (Math.abs(point.clientX - start.x) > TAP_SLOP || Math.abs(point.clientY - start.y) > TAP_SLOP) return;
      const target = event.target instanceof Element ? event.target : null;
      const field = keyboardFieldOf(target);
      if (!field || field === document.activeElement) return;
      preparePlainSearch(field);
      // Left to iOS, focus pans the whole page (headers and lists leave the screen).
      // Focusing first without scrolling avoids that; the tap still places the caret.
      field.focus({ preventScroll: true });
    };
    const onTouchCancel = () => {
      fingersDown = false;
      touch = null;
      if (root.hasAttribute("data-keyboard-open")) schedule();
    };
    const onScroll = (event: Event) => { lastScroll = event.timeStamp; };
    const onResize = () => {
      revealWanted = true;
      schedule();
    };
    // The keyboard's Search key shows the results, as on iOS.
    const onKeyDown = (event: KeyboardEvent) => {
      const field = event.target;
      if (event.key !== "Enter" || event.isComposing || !(field instanceof HTMLInputElement) || field.type !== "search" || !isPhoneLayout()) return;
      window.setTimeout(() => { if (document.activeElement === field) field.blur(); });
    };
    const onFocusIn = () => {
      lastFocus = performance.now();
      revealWanted = true;
      if (root.hasAttribute("data-keyboard-open")) schedule();
    };

    document.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    document.addEventListener("touchend", onTouchEnd, { capture: true, passive: true });
    document.addEventListener("touchcancel", onTouchCancel, { capture: true, passive: true });
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("keydown", onKeyDown);
    viewport.addEventListener("resize", onResize);
    viewport.addEventListener("scroll", settle);
    return () => {
      document.removeEventListener("touchstart", onTouchStart, { capture: true });
      document.removeEventListener("touchend", onTouchEnd, { capture: true });
      document.removeEventListener("touchcancel", onTouchCancel, { capture: true });
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("keydown", onKeyDown);
      viewport.removeEventListener("resize", onResize);
      viewport.removeEventListener("scroll", settle);
      cancelAnimationFrame(frameRequest);
      window.clearTimeout(settleTimer);
      close();
    };
  }, []);

  return null;
}
