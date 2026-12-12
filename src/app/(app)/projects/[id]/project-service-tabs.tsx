"use client";

import { Children, createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useUrlTab } from "@/lib/use-url-tab";

type TabContextValue = { active: string; setActive: (id: string) => void };
const TabContext = createContext<TabContextValue | null>(null);

export function ProjectServiceTabs({ children, initialActive }: { children: ReactNode; initialActive?: string }) {
  const items = useMemo(() => Children.toArray(children).filter((child): child is React.ReactElement<ProjectServiceTabProps> => Boolean(child && typeof child === "object" && "props" in child)), [children]);
  const ids = useMemo(() => items.map((item) => item.props.id), [items]);
  const [active, setActive] = useUrlTab<string>("tab", ids, initialActive ?? ids[0] ?? "");
  const tablistRef = useRef<HTMLDivElement>(null);

  // Phones scroll the tab strip sideways: keep the selected tab in view
  // (deep links like ?tab=media, or a jump from an overview tile). Only the
  // strip scrolls; scrollIntoView would also move the page.
  useEffect(() => {
    const list = tablistRef.current;
    const tab = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const listBox = list.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    const inset = 16;
    if (tabBox.left >= listBox.left + inset && tabBox.right <= listBox.right - inset) return;
    const target = list.scrollLeft + tabBox.left - listBox.left - (listBox.width - tabBox.width) / 2;
    list.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
  }, [active]);

  return (
    <TabContext.Provider value={{ active, setActive }}>
      <div className="rounded-card border border-border bg-surface overflow-hidden max-lg:overflow-visible max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent">
        <div ref={tablistRef} role="tablist" className="flex snap-x snap-mandatory gap-1 overflow-x-auto border-b border-border-soft p-2 [&::-webkit-scrollbar]:h-0 max-lg:-mx-ios-inset max-lg:snap-none max-lg:gap-1.5 max-lg:border-0 max-lg:px-ios-inset max-lg:pb-ios-section max-lg:pt-0">
          {items.map((item) => {
            const selected = item.props.id === active;
            return (
              <button
                key={item.props.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`project-service-panel-${item.props.id}`}
                id={`project-service-tab-${item.props.id}`}
                onClick={() => setActive(item.props.id)}
                className={cn(
                  "inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-[10px] px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 min-w-11",
                  selected ? "bg-primary-50 text-primary-700 dark:bg-primary-950/40 dark:text-primary-300" : "text-slate-500 hover:bg-surface-2 hover:text-slate-900 dark:hover:text-slate-200",
                  // Phones: iOS capsule segments.
                  "max-lg:min-h-[38px] max-lg:!rounded-full max-lg:text-[15px]",
                  selected ? "max-lg:bg-ios-accent max-lg:text-white dark:max-lg:bg-ios-accent dark:max-lg:text-white" : "max-lg:bg-surface max-lg:text-ios-label",
                )}
                data-button-radius="pill"
              >
                {item.props.icon && (
                  <span
                    aria-hidden="true"
                    data-project-tab-icon={item.props.id}
                    className="shrink-0 [&_svg]:h-4 [&_svg]:w-4"
                  >
                    {item.props.icon}
                  </span>
                )}
                {item.props.label}
                {item.props.count !== undefined && (
                  <span className={cn(
                    "rounded-full px-1.5 py-0.5 font-mono text-[10px]",
                    selected ? "bg-primary-100 text-primary-800 dark:bg-primary-900 max-lg:bg-white/25 max-lg:text-white dark:max-lg:bg-white/25" : "bg-surface-2 text-slate-500",
                  )}>{item.props.count}</span>
                )}
              </button>
            );
          })}
        </div>
        {children}
      </div>
    </TabContext.Provider>
  );
}

export type ProjectServiceTabProps = {
  id: string;
  label: string;
  icon?: ReactNode;
  count?: number;
  children: ReactNode;
};

export function ProjectServiceTab({ id, children }: ProjectServiceTabProps) {
  const context = useContext(TabContext);
  const active = context?.active === id;
  return (
    <div
      role="tabpanel"
      id={`project-service-panel-${id}`}
      aria-labelledby={`project-service-tab-${id}`}
      hidden={!active}
      className={cn("p-3 sm:p-4 max-lg:p-0", active && "block")}
    >
      {children}
    </div>
  );
}

/** Switches the enclosing ProjectServiceTabs to `tab` when pressed. */
export function ProjectServiceTabButton({
  tab,
  className,
  children,
}: {
  tab: string;
  className?: string;
  children: ReactNode;
}) {
  const context = useContext(TabContext);
  return (
    <button
      type="button"
      onClick={() => {
        context?.setActive(tab);
        document.getElementById(`project-service-tab-${tab}`)?.focus({ preventScroll: true });
      }}
      className={className}
    >
      {children}
    </button>
  );
}
