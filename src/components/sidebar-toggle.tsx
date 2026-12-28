"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { SIDEBAR_COOKIE, type SidebarState } from "@/lib/theme/config";
import { persistAppearancePreference } from "@/lib/theme/client-preference";
import { Button } from "@/components/ui/button";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sidebar"] });
  return () => observer.disconnect();
}

function isCollapsed() {
  return document.documentElement.getAttribute("data-sidebar") === "collapsed";
}

function setSidebar(state: SidebarState) {
  document.documentElement.setAttribute("data-sidebar", state);
  persistAppearancePreference(SIDEBAR_COOKIE, state);
}

/**
 * Hides or shows the desktop sidebar through data-sidebar on <html>; the CSS in
 * globals.css does the hiding, so the first paint is already right after a reload.
 *
 * One button for both states, so it keeps keyboard focus when pressed. It hangs
 * on the sidebar's moving edge: in the store name row with the menu shown, on a
 * slim strip with it hidden. The strip has its own place in the page, because
 * page headers differ too much in padding for a floating button to clear them.
 */
export function SidebarToggle({ initial }: { initial: SidebarState }) {
  const t = useTranslations();
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => initial === "collapsed");
  const label = t(collapsed ? "nav.showSidebar" : "nav.hideSidebar");

  return (
    <Button
      type="button"
      variant="ghost"
      size="iconSm"
      aria-label={label}
      aria-expanded={!collapsed}
      aria-controls="app-sidebar"
      title={label}
      onClick={() => setSidebar(collapsed ? "expanded" : "collapsed")}
      className="sidebar-toggle focus-visible:ring-inset focus-visible:ring-offset-0 max-lg:hidden print:hidden"
    >
      {/* Drawn here, not from lucide: the bar's width is animated in globals.css. */}
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
        <rect x="2.25" y="3.25" width="15.5" height="13.5" rx="4" stroke="currentColor" strokeWidth="1.35" />
        <rect className="sidebar-toggle-bar" x="5" y="6" width="4" height="8" rx="1" fill="currentColor" />
      </svg>
    </Button>
  );
}
