export type KeyboardFrame = {
  open: boolean;
  /** Offset that puts a `position: fixed; bottom` surface right above the keyboard (0 when closed). */
  inset: number;
  /** Keyboard height over the layout viewport, whether or not iOS panned the page (0 when closed). */
  height: number;
  /** Height that stays visible above the keyboard. */
  visibleHeight: number;
};

export type ViewportMetrics = {
  innerHeight: number;
  clientHeight: number;
  viewportHeight: number;
  offsetTop: number;
  scale: number;
};

/** Anything smaller is browser chrome or a hardware keyboard's shortcut bar. */
const MIN_KEYBOARD_HEIGHT = 100;

/**
 * Once iOS pans the page to show a field, `window.innerHeight` shrinks to the
 * visible part, so it alone reports the keyboard as closed. The root element's
 * `clientHeight` keeps the full layout height.
 */
export function keyboardFrame({ innerHeight, clientHeight, viewportHeight, offsetTop, scale }: ViewportMetrics): KeyboardFrame {
  const visibleHeight = Math.round(viewportHeight);
  const height = Math.round(Math.max(innerHeight, clientHeight) - viewportHeight);
  // Pinch zoom also shrinks the visual viewport.
  if (scale > 1.05 || height < MIN_KEYBOARD_HEIGHT) return { open: false, inset: 0, height: 0, visibleHeight };
  return { open: true, inset: Math.max(0, Math.round(height - offsetTop)), height, visibleHeight };
}

export function readKeyboardFrame(viewport: VisualViewport): KeyboardFrame {
  return keyboardFrame({
    innerHeight: window.innerHeight,
    clientHeight: document.documentElement.clientHeight,
    viewportHeight: viewport.height,
    offsetTop: viewport.offsetTop,
    scale: viewport.scale,
  });
}

/**
 * How far a scroller must move so the span [top, bottom] fits in [bandTop, bandBottom].
 * The bottom edge wins nothing when the span is taller than the band: its start stays visible.
 */
export function revealDelta(top: number, bottom: number, bandTop: number, bandBottom: number): number {
  if (top < bandTop || bottom - top > bandBottom - bandTop) return Math.round(top - bandTop);
  if (bottom > bandBottom) return Math.round(bottom - bandBottom);
  return 0;
}

const NON_TEXT_INPUTS = new Set([
  "button", "checkbox", "color", "date", "datetime-local", "file", "hidden",
  "image", "month", "radio", "range", "reset", "submit", "time", "week",
]);

/** The editable field (one that brings up the keyboard) this element is or sits in. */
export function keyboardFieldOf(element: Element | null): HTMLElement | null {
  const field = element?.closest<HTMLElement>("input, textarea, [contenteditable='true'], [contenteditable='']");
  if (!field) return null;
  if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
    if (field.disabled || field.readOnly || NON_TEXT_INPUTS.has(field.type) || field.inputMode === "none") return null;
  }
  return field;
}

/** Whether a computed `background-color` hides what is behind it. */
export function isOpaqueColor(color: string): boolean {
  if (color === "transparent") return false;
  // rgba(0, 0, 0, 0.4) or the modern "… / 0.4)".
  const alpha = /^rgba\((?:[^,]+,){3}\s*([\d.]+%?)\s*\)$/.exec(color)?.[1] ?? /\/\s*([\d.]+%?)\s*\)$/.exec(color)?.[1];
  if (alpha === undefined) return true;
  return alpha.endsWith("%") ? Number.parseFloat(alpha) >= 95 : Number(alpha) >= 0.95;
}
