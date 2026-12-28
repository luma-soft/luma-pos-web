"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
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
 * One button for both states, outside the sidebar: it keeps keyboard focus when
 * pressed. With the sidebar open it sits in the store name row; with it hidden
 * it is a slim full-height strip on the left edge. Page headers differ too much
 * in padding for a floating button to stay clear of every title.
 */
export function SidebarToggle({ initial }: { initial: SidebarState }) {
  const t = useTranslations();
  const collapsed = useSyncExternalStore(subscribe, isCollapsed, () => initial === "collapsed");
  const label = t(collapsed ? "nav.showSidebar" : "nav.hideSidebar");
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;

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
      className="sidebar-toggle z-30 focus-visible:ring-inset focus-visible:ring-offset-0 max-lg:hidden print:hidden"
    >
      <Icon aria-hidden="true" />
    </Button>
  );
}
