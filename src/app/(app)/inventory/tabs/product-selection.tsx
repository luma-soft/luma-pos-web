"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Ban,
  Barcode,
  ClipboardList,
  FileText,
  Loader2,
  MoreHorizontal,
  PackagePlus,
  RotateCcw,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { settleAction } from "@/lib/settle-action";
import { Routes } from "@/lib/routes";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import {
  bulkDeleteProducts,
  bulkResumeSellingProducts,
  bulkStopSellingProducts,
} from "@/lib/actions/products";
import { cn } from "@/lib/utils";
import { controlHeightClassName } from "@/components/ui/button-variants";
import { useProductCatalog } from "@/components/product-catalog-provider";

type ProductSelectionContextValue = {
  selectedIds: Set<string>;
  selectedVisibleIds: string[];
  activeIds: Set<string>;
  allSelected: boolean;
  toggle: (id: string) => void;
  toggleMany: (ids: string[]) => void;
  toggleAll: () => void;
  replace: (ids: Set<string>) => void;
};

const ProductSelectionContext =
  createContext<ProductSelectionContextValue | null>(null);

export function ProductSelectionProvider({
  visibleProducts,
  children,
}: {
  visibleProducts: Array<{ id: string; isActive: boolean }>;
  children: ReactNode;
}) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const visibleKey = visibleProducts.map((product) => product.id).join(",");
  const activeKey = visibleProducts.filter((product) => product.isActive).map((product) => product.id).join(",");
  const activeIds = useMemo(() => new Set(activeKey ? activeKey.split(",") : []), [activeKey]);
  const stableVisibleIds = useMemo(
    () => (visibleKey ? visibleKey.split(",") : []),
    [visibleKey],
  );
  const selectedVisibleIds = stableVisibleIds.filter((id) =>
    selectedIds.has(id),
  );
  const allSelected =
    stableVisibleIds.length > 0 &&
    selectedVisibleIds.length === stableVisibleIds.length;

  useEffect(() => {
    const visible = new Set(stableVisibleIds);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- selection is scoped to the current filtered page
    setSelectedIds((current) => {
      const next = new Set([...current].filter((id) => visible.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [stableVisibleIds]);

  function toggle(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelectedIds(
      allSelected ? new Set() : new Set(stableVisibleIds),
    );
  }

  function toggleMany(ids: string[]) {
    setSelectedIds((current) => {
      const next = new Set(current);
      const remove = ids.every((id) => current.has(id));
      for (const id of ids) {
        if (remove) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  }

  return (
    <ProductSelectionContext.Provider
      value={{
        selectedIds,
        selectedVisibleIds,
        activeIds,
        allSelected,
        toggle,
        toggleMany,
        toggleAll,
        replace: setSelectedIds,
      }}
    >
      {children}
    </ProductSelectionContext.Provider>
  );
}

export function useProductSelection() {
  const context = useContext(ProductSelectionContext);
  if (!context) {
    throw new Error(
      "useProductSelection must be used inside ProductSelectionProvider",
    );
  }
  return context;
}

export function ProductBulkActions() {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const { selectedVisibleIds: ids, activeIds, replace } = useProductSelection();
  const activeSelectedIds = ids.filter((id) => activeIds.has(id));
  const inactiveSelectedIds = ids.filter((id) => !activeIds.has(id));
  const catalog = useProductCatalog();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (ids.length === 0) return null;

  async function changeSellingStatus(isActive: boolean) {
    setOpen(false);
    // Mixed selections expose both actions; only change products whose status needs updating.
    const targetIds = isActive ? inactiveSelectedIds : activeSelectedIds;
    if (targetIds.length === 0) return;
    const confirmed = await dialog.confirm({
      title: t(isActive ? "products.bulk.resumeTitle" : "products.bulk.stopTitle"),
      description: t(isActive ? "products.bulk.resumeDescription" : "products.bulk.stopDescription", {
        count: targetIds.length,
      }),
      confirmLabel: t(isActive ? "products.actions.resumeSelling" : "products.actions.stopSelling"),
      variant: isActive ? "default" : "warning",
    });
    if (!confirmed) return;
    startTransition(async () => {
      const result = isActive
        ? await settleAction(bulkResumeSellingProducts(targetIds))
        : await settleAction(bulkStopSellingProducts(targetIds));
      if (!result.ok) {
        await dialog.alert({
          description: t(result.error as never),
          variant: "destructive",
        });
        return;
      }
      replace(new Set());
      await catalog.refresh();
      router.refresh();
    });
  }

  async function remove() {
    setOpen(false);
    const confirmed = await dialog.confirm({
      title: t("products.bulk.deleteTitle"),
      description: t("products.bulk.deleteDescription", {
        count: ids.length,
      }),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!confirmed) return;
    startTransition(async () => {
      const result = await settleAction(bulkDeleteProducts(ids));
      if (!result.ok) {
        await dialog.alert({
          description: t(result.error as never),
          variant: "destructive",
        });
        return;
      }
      const failed = new Set(result.data.failedIds);
      const failureDetails = result.data.failures.slice(0, 5).map(({ id, sku, name, error }) => {
        const label = [sku || id, name].filter(Boolean).join(" — ");
        return `${label}: ${t(error as never)}`;
      });
      const remainingFailures = result.data.failures.length - failureDetails.length;
      replace(failed);
      await catalog.refresh();
      router.refresh();
      await dialog.alert({
        title: t("products.bulk.deleteResultTitle"),
        description:
          failed.size > 0
            ? [
                t("products.bulk.deletePartial", {
                  deleted: result.data.deleted,
                  failed: failed.size,
                }),
                ...failureDetails,
                ...(remainingFailures > 0
                  ? [t("products.bulk.deleteMoreFailures", { count: remainingFailures })]
                  : []),
              ].join("\n")
            : t("products.bulk.deleteSuccess", {
                count: result.data.deleted,
              }),
        variant: failed.size > 0 ? "warning" : "default",
      });
    });
  }

  function printLabels() {
    setOpen(false);
    const params = new URLSearchParams({ ids: ids.join(","), from: "inventory" });
    router.push(`${Routes.productLabels(ids[0])}?${params.toString()}`, { scroll: false });
  }

  function openPurchase() {
    setOpen(false);
    router.push(Routes.purchaseNewForProducts(ids));
  }

  function openPos(kind: "invoice" | "booking" | "return_quick" | "quote") {
    setOpen(false);
    router.push(Routes.posForProducts(kind, ids));
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        disabled={pending}
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={t("products.bulk.moreWithCount", {
          count: ids.length,
        })}
        title={t("products.bulk.moreWithCount", {
          count: ids.length,
        })}
        className={cn(
          "inline-flex min-w-11 items-center justify-center gap-2 rounded-lg border border-border bg-surface px-3.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-surface-2 disabled:opacity-60",
          controlHeightClassName,
          open && "border-primary-300 bg-primary-50 text-primary-700",
        )}
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <MoreHorizontal className="h-5 w-5" />
        )}
        <span>{ids.length}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 min-w-56 rounded-xl border border-border bg-surface p-1 shadow-xl">
          <button
            type="button"
            onClick={openPurchase}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
          >
            <PackagePlus className="h-4 w-4 text-primary-600" />
            {t("products.actions.purchase")}
          </button>
          <button
            type="button"
            onClick={() => openPos("invoice")}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
          >
            <ShoppingCart className="h-4 w-4 text-primary-600" />
            {t("nav.pos")}
          </button>
          <button
            type="button"
            onClick={() => openPos("booking")}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
          >
            <ClipboardList className="h-4 w-4 text-primary-600" />
            {t("nav.bookings")}
          </button>
          <button
            type="button"
            onClick={() => openPos("return_quick")}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
          >
            <RotateCcw className="h-4 w-4 text-primary-600" />
            {t("nav.returns")}
          </button>
          <button
            type="button"
            onClick={() => openPos("quote")}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
          >
            <FileText className="h-4 w-4 text-primary-600" />
            {t("nav.quotes")}
          </button>
          <div className="my-1 border-t border-border-soft" />
          <button
            type="button"
            onClick={printLabels}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
          >
            <Barcode className="h-4 w-4 text-primary-600" />
            {t("products.actions.printLabels")}
          </button>
          <div className="my-1 border-t border-border-soft" />
          {activeSelectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => void changeSellingStatus(false)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
            >
              <Ban className="h-4 w-4 text-amber-600" />
              {t("products.actions.stopSelling")}
            </button>
          )}
          {inactiveSelectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => void changeSellingStatus(true)}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
            >
              <RotateCcw className="h-4 w-4 text-primary-600" />
              {t("products.actions.resumeSelling")}
            </button>
          )}
          <button
            type="button"
            onClick={remove}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
          >
            <Trash2 className="h-4 w-4" />
            {t("products.actions.delete")}
          </button>
        </div>
      )}
    </div>
  );
}
