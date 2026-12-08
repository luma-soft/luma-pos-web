"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MouseEvent, ReactNode } from "react";
import { useTranslations } from "next-intl";
import { beginPendingPush } from "@/components/mobile-push-stack";
import { Routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

/**
 * Links a document line to its product. Deleted (or missing) products render
 * as plain, non-interactive text so they cannot be opened.
 */
export function ProductRecordLink({
  productId,
  deleted = false,
  className,
  linkClassName,
  newTab = false,
  unitName,
  children,
}: {
  productId: string | null | undefined;
  deleted?: boolean;
  /** Layout classes shared by the link and the plain fallback. */
  className?: string;
  /** Link-only styling (accent color, hover, pressed state). */
  linkClassName?: string;
  newTab?: boolean;
  /** Opens the detail projected to this unit (e.g. the unit sold on the line). */
  unitName?: string | null;
  children: ReactNode;
}) {
  const t = useTranslations();
  const router = useRouter();
  if (!productId || deleted) {
    return <div className={className}>{children}</div>;
  }
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (newTab || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    // Phones: the product route loads behind an empty loading slot, and the
    // document overlay (order/purchase detail) leaves with the old URL. Push
    // the nav bar + skeleton at once so the screen is never blank meanwhile.
    beginPendingPush(t("mobile.products.title"), () => {
      if (window.location.pathname.startsWith("/products/")) router.back();
    });
  };
  return (
    <Link
      href={unitName ? `${Routes.productDetail(productId)}?unit=${encodeURIComponent(unitName)}` : Routes.productDetail(productId)}
      className={cn(className, linkClassName)}
      onClick={onClick}
      {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </Link>
  );
}
