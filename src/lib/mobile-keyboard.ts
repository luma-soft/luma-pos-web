import { flushSync } from "react-dom";

/** Phone layouts: the software keyboard matters (mirrors the `lg` breakpoint). */
export function isPhoneLayout() {
  return typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches;
}

function blurActiveField() {
  const field = document.activeElement;
  if (field instanceof HTMLElement && field.matches("input,textarea")) flushSync(() => field.blur());
}

/**
 * Props for a picker's option list on phones.
 *
 * - Tapping an option dismisses the keyboard at click time. The global
 *   outside-press handler skips `[data-keyboard-managed]`: blurring on
 *   pointerdown resizes the viewport mid-tap and Safari drops the click.
 * - Dragging the list dismisses the keyboard, like a native iOS list.
 */
export const keyboardManagedListProps = {
  "data-keyboard-managed": "",
  onTouchMove: () => {
    if (isPhoneLayout()) blurActiveField();
  },
  onClickCapture: (event: { target: EventTarget }) => {
    if (!isPhoneLayout() || (event.target as HTMLElement).closest("input,textarea,select")) return;
    blurActiveField();
  },
} as const;

/** Search fields for names, SKUs and phone numbers: no autocorrect bubble or auto-caps. */
export const searchFieldKeyboardProps = {
  autoComplete: "off",
  autoCorrect: "off",
  autoCapitalize: "none",
  spellCheck: false,
  enterKeyHint: "search",
} as const;

/** Codes and identifiers (tax code, SKU, Zalo id): typed exactly, never "corrected". */
export const codeFieldKeyboardProps = {
  autoCorrect: "off",
  autoCapitalize: "none",
  spellCheck: false,
} as const;

/** Phone numbers open the phone pad, like the native forms. */
export const phoneFieldKeyboardProps = { ...codeFieldKeyboardProps, inputMode: "tel" } as const;
