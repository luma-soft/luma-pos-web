"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * `--mobile-safe-top` defaults to the safe-area inset. A host with its own
 * chrome above the screen (the offline shell's status banner) sets it to 0
 * and moves the bar down with `--mobile-bar-top`.
 *
 * UINavigationBar with prefersLargeTitles: a fixed 44pt bar holds the back
 * button and toolbar icons; the 34pt large title scrolls with the content and,
 * once it has slid under the bar, the bar fades in its blurred background and
 * a centred 17pt inline title. Phones only.
 */
export function MobileLargeTitleHeader({
  title,
  subtitle,
  leading,
  trailing,
  bottom,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  bottom?: ReactNode;
  className?: string;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const bar = barRef.current;
    const heading = titleRef.current;
    if (!bar || !heading) return;
    let observer: IntersectionObserver | undefined;
    const observe = () => {
      observer?.disconnect();
      // The large title counts as gone once it is fully under the bar. The
      // bar's bottom edge (not its height) also covers a host that places it
      // below its own chrome, like the offline shell's status banner.
      const barBottom = bar.getBoundingClientRect().bottom;
      observer = new IntersectionObserver(
        ([entry]) => setCollapsed(!entry.isIntersecting && entry.boundingClientRect.top < barBottom),
        { rootMargin: `-${barBottom}px 0px 0px 0px`, threshold: 0 },
      );
      observer.observe(heading);
    };
    observe();
    window.addEventListener("resize", observe);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", observe);
    };
  }, []);

  return (
    <header className={cn("bg-canvas lg:hidden", className)}>
      <div
        ref={barRef}
        className={cn(
          "fixed inset-x-0 top-(--mobile-bar-top,0px) z-30 pt-(--mobile-safe-top) transition-[background-color,box-shadow,backdrop-filter] duration-200 lg:hidden",
          collapsed
            ? "bg-canvas/80 shadow-[0_0.5px_0_rgb(0_0_0/0.14)] backdrop-blur-xl backdrop-saturate-150 dark:shadow-[0_0.5px_0_rgb(255_255_255/0.14)]"
            : "bg-transparent",
        )}
      >
        <div className="relative flex h-11 items-center gap-2 px-ios-inset">
          <div className="flex min-w-0 shrink-0 items-center">{leading}</div>
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-x-[92px] truncate text-center text-[17px] font-semibold transition-opacity duration-200",
              collapsed ? "opacity-100" : "opacity-0",
            )}
          >
            {title}
          </div>
          {trailing && <div className="ml-auto flex shrink-0 items-center gap-2">{trailing}</div>}
        </div>
      </div>
      <div className="h-[calc(var(--mobile-safe-top)+2.75rem)]" aria-hidden="true" />
      <div className="px-ios-inset pb-3">
        <h1 ref={titleRef} className="truncate text-[34px] font-bold leading-[41px] tracking-[0.01em]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[13px] font-normal leading-[18px] text-ios-label-secondary">{subtitle}</p>}
        {bottom && <div className="mt-2.5">{bottom}</div>}
      </div>
    </header>
  );
}
