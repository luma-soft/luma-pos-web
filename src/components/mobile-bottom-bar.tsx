import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Phone search/filter bar pinned at the bottom of a list, above the tab bar
 * (SwiftUI `.safeAreaInset(edge: .bottom)` with LumaSearchFilterBar). While the
 * keyboard is open it rides on top of the keyboard instead (KeyboardAvoider
 * moves `--mobile-bar-bottom`). Renders a spacer so the last rows are not
 * hidden behind it. Desktop renders nothing.
 */
export function MobileBottomSearchBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <>
      <div className="h-[72px] lg:hidden" aria-hidden="true" />
      <div
        data-keyboard-aware=""
        className={cn(
          "keyboard-bar fixed inset-x-0 bottom-(--mobile-bar-bottom) z-30 border-t border-border bg-surface px-ios-inset py-2 lg:hidden",
          // Follows the tab bar as it slides away on sub-screens.
          "transition-[bottom] duration-[350ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
          className,
        )}
      >
        {children}
      </div>
    </>
  );
}
