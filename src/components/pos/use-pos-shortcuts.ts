import { useEffect } from "react";

const TARGETS: Record<string, { selector: string; focus?: boolean }> = {
  F3: { selector: "[data-pos-catalog] input[role=combobox]", focus: true },
  F4: { selector: "[data-pos-customer] button", focus: true },
  F9: { selector: "[data-pos-submit]" },
};

/** Counter keys, the same as KiotViet: F3 finds a product, F4 a customer, F9 pays. */
export function usePosShortcuts(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = TARGETS[event.key];
      if (!target || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      // An open dialog owns the keyboard; a held key must not pay twice.
      if (event.repeat || document.querySelector('[aria-modal="true"]')) return;
      const element = document.querySelector<HTMLElement>(target.selector);
      if (target.focus) element?.focus({ preventScroll: true });
      // A disabled button ignores the click.
      element?.click();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
