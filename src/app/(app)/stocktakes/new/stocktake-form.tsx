"use client";

import { actionErrorKey } from "@/lib/action-error";
import { DocumentTimeField, documentTimePayload } from "@/components/document-time-field";
import { productDisplayName } from "@/lib/products/variant-presentation";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check, ClipboardCheck, PackageSearch, Save, Trash2 } from "lucide-react";
import { AiQuickActionButton } from "@/components/ai-quick-actions/ai-quick-action-button";
import { AiQuickActionModal } from "@/components/ai-quick-actions/ai-quick-action-modal";
import { MobileDetailHeader } from "@/components/mobile-detail-header";
import { MobileFormLineCard } from "@/components/mobile-ui";
import { DocumentLineUnitPicker } from "@/components/document-line-unit-picker";
import { ProductRecordLink } from "@/components/product-record-link";
import { isDeletedProductName } from "@/lib/products/deleted-product";
import { countedBaseQuantity, documentLineUnits, quantityInUnit, type LineUnit } from "@/lib/products/document-line-unit";
import type { AiQuickActionApplyMode } from "@/components/ai-quick-actions/types";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { QuantityInput } from "@/components/ui/quantity-input";
import { Select } from "@/components/ui/select";
import { Routes } from "@/lib/routes";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import { createStocktake } from "@/lib/actions/stocktakes";
import { useProductCatalog } from "@/components/product-catalog-provider";
import { getCatalogWarehouseStock, type ProductCatalogItem } from "@/lib/product-catalog";
import type { AiActionPreview } from "@/lib/ai/actions";
import { ProductSearchPicker } from "@/components/product-search/product-search-picker";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { StocktakeMobileForm } from "./stocktake-mobile-form";
import { ProductSearchResultLayout, ProductSearchStockLabel, productSearchMetaClass, productSearchNameClass } from "@/components/product-search/product-search-layout";
import { ProductSearchThumbnail } from "@/components/product-search/product-search-thumbnail";

export interface ProductOption {
  id: string;
  sku: string;
  barcode: string | null;
  name: string;
  baseUnit: string;
  costPrice: number;
  stock: number;
  categoryName: string | null;
  imageUrls: string[] | null;
}

export interface StocktakeFormLine {
  product: ProductOption;
  actualQty: number;
}

type Line = StocktakeFormLine;

function toProductOption(product: ProductCatalogItem, warehouseId: string): ProductOption {
  return {
    id: product.id,
    sku: product.sku,
    barcode: product.barcode,
    name: productDisplayName(product),
    baseUnit: product.baseUnit,
    costPrice: Number(product.costPrice ?? 0),
    stock: getCatalogWarehouseStock(product, warehouseId),
    categoryName: product.categoryName,
    imageUrls: product.imageUrls,
  };
}

export function StocktakeForm({
  activeWarehouseId,
  warehouses,
  initialLines = [],
  initialNote = "",
  copyFromCode,
}: {
  activeWarehouseId: string;
  warehouses: { id: string; name: string }[];
  initialLines?: StocktakeFormLine[];
  initialNote?: string;
  copyFromCode?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const catalog = useProductCatalog();

  // tồn hệ thống hiển thị được load theo kho này — đổi kho sẽ reload trang
  const warehouseId = activeWarehouseId;
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>(initialLines);
  // Unit each product is counted in. Lines always hold base quantities, which
  // is what the stocktake stores.
  const [countUnits, setCountUnits] = useState<Record<string, string>>({});
  const [note, setNote] = useState(initialNote);
  const [occurredAt, setOccurredAt] = useState("");
  const [busy, setBusy] = useState<"draft" | "balance" | null>(null);
  const [savedResult, setSavedResult] = useState<{ href: string; balanced: boolean } | null>(null);
  const submitInFlightRef = useRef(false);
  const [error, setError] = useState("");
  const [aiQuickOpen, setAiQuickOpen] = useState(false);
  const phone = usePhoneLayout();

  const added = useMemo(() => new Set(lines.map((l) => l.product.id)), [lines]);
  const products = useMemo(
    () => catalog.products
      .filter((product) => product.isStockManaged)
      .map((product) => toProductOption(product, warehouseId)),
    [catalog.products, warehouseId],
  );

  const browseProducts = useMemo(
    () => products,
    [products],
  );
  const searchProducts = useCallback((query: string) => {
    return catalog.search(query, {
      stockManagedOnly: true,
      limit: catalog.products.length,
    }).map((product) => toProductOption(product, warehouseId));
  }, [catalog, warehouseId]);

  function addLine(p: ProductOption) {
    setLines((ls) => ls.some((line) => line.product.id === p.id)
      ? ls
      : [{ product: p, actualQty: p.stock }, ...ls]);
    setSearchOpen(true);
    // Keep the query and result list open so several products can be added
    // from one search. Selected rows stay visible with their quantity control.
  }

  async function applyAiPreview(preview: AiActionPreview, applyMode: AiQuickActionApplyMode) {
    const payload = preview.action?.payload && typeof preview.action.payload === "object" ? preview.action.payload as Record<string, unknown> : {};
    const values = [
      payload.sku,
      payload.productName,
      payload.product,
      payload.q,
      payload.prompt,
      ...preview.fields.map((field) => `${field.label} ${field.value}`),
      ...preview.lines.flatMap((line) => [line.label, line.value, line.meta]),
    ];
    const queries = values.filter((value): value is string => typeof value === "string" && value.trim().length > 0);
    const matched: ProductOption[] = [];
    for (const query of queries) {
      const normalized = query.toLowerCase();
      const product = products.find((item) =>
        item.sku.toLowerCase() === normalized ||
        normalized.includes(item.sku.toLowerCase()) ||
        item.name.toLowerCase().includes(normalized) ||
        normalized.includes(item.name.toLowerCase())
      );
      if (product && !matched.some((item) => item.id === product.id)) matched.push(product);
    }
    if (matched.length === 0) {
      if (queries[0]) setSearch(queries[0]);
      return;
    }
    setLines((current) => {
      const base = applyMode === "replace" ? [] : current;
      const existing = new Set(base.map((line) => line.product.id));
      return [
        ...matched.filter((product) => !existing.has(product.id)).map((product) => ({ product, actualQty: product.stock })),
        ...base,
      ];
    });
  }

  function setQty(id: string, qty: number) {
    setLines((ls) => ls.map((line) =>
      line.product.id === id ? { ...line, actualQty: Math.max(0, qty) } : line,
    ));
  }

  const catalogProductsById = useMemo(
    () => new Map(catalog.products.map((product) => [product.id, product] as const)),
    [catalog.products],
  );

  function lineUnits(product: ProductOption): LineUnit[] {
    return documentLineUnits(catalogProductsById.get(product.id), { unitName: product.baseUnit, unitMultiplier: 1 });
  }

  function countUnit(product: ProductOption): LineUnit {
    return lineUnits(product).find((unit) => unit.unitName === countUnits[product.id])
      ?? { unitName: product.baseUnit, unitMultiplier: 1 };
  }

  function setCountedQty(product: ProductOption, quantity: number) {
    setQty(product.id, countedBaseQuantity(quantity, countUnit(product).unitMultiplier, product.stock));
  }

  function unitPicker(product: ProductOption, size?: "sm") {
    return (
      <DocumentLineUnitPicker
        units={lineUnits(product)}
        value={countUnit(product).unitName}
        productName={productDisplayName(product)}
        size={size}
        onChange={(unitName) => setCountUnits((current) => ({ ...current, [product.id]: unitName }))}
      />
    );
  }

  const totals = useMemo(() => {
    let matched = 0, diffCount = 0, diffQty = 0, diffValue = 0;
    for (const l of lines) {
      const d = l.actualQty - l.product.stock;
      if (Math.abs(d) < 1e-9) matched++;
      else {
        diffCount++;
        diffQty += d;
        diffValue += d * l.product.costPrice;
      }
    }
    return { matched, diffCount, diffQty, diffValue };
  }, [lines]);

  async function submit(balanceNow: boolean) {
    if (lines.length === 0 || busy || submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    if (balanceNow) {
      const ok = await dialog.confirm({
        description: t("stocktakes.balanceConfirm"),
        confirmLabel: t("stocktakes.balance"),
        variant: "warning",
      });
      if (!ok) {
        submitInFlightRef.current = false;
        return;
      }
    }
    setBusy(balanceNow ? "balance" : "draft");
    setError("");
    let savedSuccessfully = false;
    try {
      const res = await createStocktake({
        warehouseId,
        note: note || undefined,
        occurredAt: documentTimePayload(occurredAt),
        balanceNow,
        items: lines.map((l) => ({ productId: l.product.id, actualQty: l.actualQty })),
      });
      if (res.ok) {
        savedSuccessfully = true;
        void catalog.refresh();
        const destination = Routes.stocktakeDetail(res.data.id);
        setSavedResult({ href: destination, balanced: balanceNow });
        // A client-side push right after the save can be dropped, leaving the
        // saved form on screen; load the document directly, as the receipt form does.
        window.location.assign(destination);
      } else {
        setError(t(res.error as never));
      }
    } catch (caught) {
      if (!savedSuccessfully) setError(t(actionErrorKey(caught)));
    } finally {
      if (!savedSuccessfully) submitInFlightRef.current = false;
      setBusy(null);
    }
  }

  const productPicker = (
    <ProductSearchPicker
      query={search}
      onQueryChange={setSearch}
      browseItems={browseProducts}
      loadItems={searchProducts}
      itemKey={(product) => product.id}
      scan={(product) => ({ id: product.id, barcode: product.barcode, sku: product.sku, name: product.name })}
      onSelect={addLine}
      isItemSelected={(product) => added.has(product.id)}
      keepOpenOnSelect
      open={searchOpen}
      onOpenChange={setSearchOpen}
      placeholder={t("stocktakes.searchPlaceholder")}
      mobileFullScreen={{
        title: t("mobile.pos.productSearchTitle"),
        subtitle: t("mobile.pos.productSearchSubtitle"),
        backLabel: t("common.back"),
        doneLabel: t("mobile.invoices.selectDone"),
        selectedCount: added.size,
      }}
      emptyMessage={t("common.noResults")}
      loadingMessage={t("common.loading")}
      unavailableMessage={t("common.error")}
      closeLabel={t("common.close")}
      catalogStatus={catalog.status === "loading" ? "loading" : catalog.status === "unavailable" ? "unavailable" : "ready"}
      className="flex-1"
      inputClassName="bg-canvas text-base"
      renderItem={(product, { selected }) => (
        <ProductSearchResultLayout
          selected={selected}
          leading={<ProductSearchThumbnail product={product} />}
          summary={<>
            <div className={productSearchNameClass}>{productDisplayName(product)}</div>
            <div className={cn(productSearchMetaClass, "font-mono")}>{product.sku}</div>
            <ProductSearchStockLabel
              quantity={product.stock}
              unit={product.baseUnit}
              label={t("pos.stockLabel")}
              location={warehouses.find((warehouse) => warehouse.id === warehouseId)?.name}
            />
          </>}
          controls={selected ? (
            <div onClick={(event) => event.stopPropagation()}>
              <QuantityInput
                size="sm"
                className="w-[8.25rem] max-lg:w-[124px]"
                min={0}
                value={lines.find((line) => line.product.id === product.id)?.actualQty ?? 0}
                onChange={(quantity) => setQty(product.id, quantity)}
                inputLabel={t("common.productQuantity", { product: product.name })}
              />
            </div>
          ) : undefined}
        />
      )}
    />
  );

  // Phones: NativeStocktakeCreateView. The desktop form stays below `lg`-hidden.
  const mobileForm = (
    <StocktakeMobileForm
      lines={lines}
      totals={totals}
      warehouses={warehouses}
      warehouseId={warehouseId}
      note={note}
      occurredAt={occurredAt}
      busy={busy}
      error={error}
      savedHref={savedResult?.href ?? null}
      onCancel={() => router.back()}
      onSelectProducts={() => setSearchOpen(true)}
      countUnit={countUnit}
      unitPicker={unitPicker}
      onQuantityChange={setCountedQty}
      onRemove={(id) => setLines((ls) => ls.filter((line) => line.product.id !== id))}
      onWarehouseChange={(id) => router.push(`${Routes.StocktakeNew}?wh=${id}`)}
      onNoteChange={setNote}
      onOccurredAtChange={setOccurredAt}
      onSaveDraft={() => void submit(false)}
      onBalance={() => void submit(true)}
    />
  );

  return (
    <>
    {mobileForm}
    {phone && searchOpen && <div className="lg:hidden">{productPicker}</div>}
    <div className="min-h-dvh bg-canvas p-4 max-lg:hidden sm:p-6">
      <MobileDetailHeader
        backHref={Routes.Stocktakes}
        returnToOpener
        backLabel={t("common.back")}
        title={t("stocktakes.createNew")}
        subtitle={copyFromCode ? t("stocktakes.copyingFrom", { code: copyFromCode }) : t("stocktakes.balanceHint")}
        badge={<span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-semibold text-primary-700 dark:bg-primary-950 dark:text-primary-200">{t("stocktakes.status.draft")}</span>}
        actions={warehouses.length > 1 && <div className="hidden min-w-44 sm:block">
          <Select
            value={warehouseId}
            onChange={(e) => router.push(`${Routes.StocktakeNew}?wh=${e.target.value}`)}
            disabled={lines.length > 0}
            options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
            rootClassName="w-full"
            className="font-medium"
            title={lines.length > 0 ? t("stocktakes.warehouseLocked") : undefined}
          />
        </div>}
      />
      {warehouses.length > 1 && <div className="mb-4 sm:hidden">
        <Select
          value={warehouseId}
          onChange={(e) => router.push(`${Routes.StocktakeNew}?wh=${e.target.value}`)}
          disabled={lines.length > 0}
          options={warehouses.map((w) => ({ value: w.id, label: w.name }))}
          rootClassName="w-full"
          className="h-11 font-medium"
          title={lines.length > 0 ? t("stocktakes.warehouseLocked") : undefined}
        />
      </div>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="min-w-0 rounded-card bg-surface shadow-e1">
          <div className="rounded-t-card border-b border-border-soft bg-surface px-4 py-4 sm:px-5">
            <div className="relative">
              <div className="flex gap-2">
                {!phone && productPicker}
                <AiQuickActionButton onClick={() => setAiQuickOpen(true)} label={t("aiQuick.stock.create_stocktake.label")} className="h-12 w-14" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 border-b border-border-soft bg-canvas/45 px-4 py-3 text-xs sm:grid-cols-4">
            <InlineMetric label={t("stocktakes.summary.checked")} value={String(lines.length)} />
            <InlineMetric label={t("stocktakes.summary.matched")} value={String(totals.matched)} tone="ok" />
            <InlineMetric label={t("stocktakes.summary.diff")} value={String(totals.diffCount)} tone="warn" />
            <InlineMetric label={t("stocktakes.cols.diffValue")} value={formatCurrency(totals.diffValue)} tone={totals.diffValue > 0 ? "ok" : totals.diffValue < 0 ? "er" : undefined} />
          </div>

          {lines.length === 0 ? (
            <div className="p-4 sm:p-6">
              <div className="flex min-h-[420px] flex-col items-center justify-center rounded-card bg-canvas/55 px-6 py-14 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-card bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-200">
                <PackageSearch className="h-7 w-7" />
              </div>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">{t("stocktakes.noLines")}</p>
              <p className="mt-1 max-w-sm text-xs text-slate-400">{t("stocktakes.emptyHint")}</p>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2 p-3 lg:hidden">
                {lines.map((l) => {
                  const diff = l.actualQty - l.product.stock;
                  return (
                    <MobileFormLineCard
                      key={l.product.id}
                      title={productDisplayName(l.product)}
                      subtitle={`${l.product.sku} · ${l.product.baseUnit}`}
                      amount={diff !== 0 ? formatCurrency(diff * l.product.costPrice) : "—"}
                      actions={(
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => setLines((current) => current.filter((item) => item.product.id !== l.product.id))}
                          className="min-h-11 text-er"
                        >
                          <Trash2 className="h-4 w-4" />
                          {t("common.delete")}
                        </Button>
                      )}
                    >
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-slate-500">{t("stocktakes.cols.systemQty")}</div>
                          <div className="flex h-11 items-center rounded-md bg-canvas px-3 text-sm font-semibold tabular-nums">{formatNumber(l.product.stock)}</div>
                        </div>
                        <div className="col-span-2 space-y-1 text-xs font-semibold text-slate-500">
                          <span>{t("stocktakes.cols.actualQty")}</span>
                          <QuantityInput
                            min={0}
                            value={l.actualQty}
                            onChange={(quantity) => setQty(l.product.id, quantity)}
                            touchTargets
                            decrementLabel={t("common.decreaseProductQuantity", { product: l.product.name })}
                            inputLabel={t("common.productQuantity", { product: l.product.name })}
                            incrementLabel={t("common.increaseProductQuantity", { product: l.product.name })}
                            className="min-h-11"
                          />
                        </div>
                        <div className="col-span-2 space-y-1">
                          <div className="text-xs font-semibold text-slate-500">{t("stocktakes.cols.diff")}</div>
                          <div className={cn("flex h-11 items-center rounded-md bg-canvas px-3 text-sm font-semibold tabular-nums", diff > 0 ? "text-ok" : diff < 0 ? "text-er" : "text-slate-400")}>
                            {Math.abs(diff) < 1e-9 ? <Check className="h-4 w-4 text-ok" /> : `${diff > 0 ? "+" : ""}${formatNumber(diff)}`}
                          </div>
                        </div>
                      </div>
                    </MobileFormLineCard>
                  );
                })}
              </div>
              <div className="hidden overflow-hidden rounded-b-card lg:block">
                <table className="w-full table-fixed text-sm">
                <colgroup>
                  <col className="w-[35%]" />
                  <col className="w-[11%]" />
                  <col className="w-[19%]" />
                  <col className="w-[11%]" />
                  <col className="w-[19%]" />
                  <col className="w-[5%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border-soft bg-canvas text-left text-[11px] text-slate-500">
                    <th className="px-4 py-3 font-semibold">{t("orders.cols.product")}</th>
                    <th className="px-2 py-3 font-semibold text-right">{t("stocktakes.cols.systemQty")}</th>
                    <th className="px-2 py-3 font-semibold text-right">{t("stocktakes.cols.actualQty")}</th>
                    <th className="px-2 py-3 font-semibold text-right">{t("stocktakes.cols.diff")}</th>
                    <th className="px-2 py-3 font-semibold text-right">{t("stocktakes.cols.diffValue")}</th>
                    <th className="px-1 py-3"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-soft">
                  {lines.map((l) => {
                    const diff = l.actualQty - l.product.stock;
                    const unit = countUnit(l.product);
                    return (
                      <tr key={l.product.id} className="transition hover:bg-surface-2/70">
                        <td className="px-4 py-3 [overflow-wrap:anywhere]">
                          {/* New tab: opening the product must not lose the unsaved count. */}
                          <ProductRecordLink productId={l.product.id} unitName={unit.unitName} deleted={isDeletedProductName(l.product.name)} newTab className="font-semibold" linkClassName="text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
                            {productDisplayName(l.product)}
                          </ProductRecordLink>
                          <div className={cn(productSearchMetaClass, "mt-0.5 flex items-center gap-2 font-mono")}>
                            <span className="min-w-0">{l.product.sku}</span>
                            <span className="w-28 shrink-0 font-sans">{unitPicker(l.product, "sm")}</span>
                          </div>
                        </td>
                        <td className="px-2 py-3 text-right tabular-nums text-slate-500 [overflow-wrap:anywhere]">{formatNumber(quantityInUnit(l.product.stock, unit.unitMultiplier))}</td>
                        <td className="px-2 py-3 text-right">
                          <QuantityInput
                            min={0}
                            value={quantityInUnit(l.actualQty, unit.unitMultiplier)}
                            onChange={(quantity) => setCountedQty(l.product, quantity)}
                            size="sm"
                            className="ml-auto w-28"
                          />
                        </td>
                        <td className={cn("px-2 py-3 text-right tabular-nums font-semibold [overflow-wrap:anywhere]", diff > 0 ? "text-ok" : diff < 0 ? "text-er" : "text-slate-400")}>
                          {Math.abs(diff) < 1e-9 ? <Check className="inline h-4 w-4 text-ok" /> : `${diff > 0 ? "+" : ""}${formatNumber(quantityInUnit(diff, unit.unitMultiplier))}`}
                        </td>
                        <td className={cn("px-2 py-3 text-right tabular-nums [overflow-wrap:anywhere]", diff !== 0 ? (diff > 0 ? "text-ok" : "text-er") : "text-slate-400")}>
                          {diff !== 0 ? formatCurrency(diff * l.product.costPrice) : "—"}
                        </td>
                        <td className="px-1 py-3">
                          <button onClick={() => setLines((ls) => ls.filter((x) => x.product.id !== l.product.id))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-er-soft hover:text-er active:scale-[0.98]">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <aside className="rounded-card bg-surface p-5 shadow-e1 xl:sticky xl:top-24 xl:self-start">
          <div className="mb-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-card bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-200">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold">{t("stocktakes.balance")}</div>
              {warehouses.length > 1 && <div className="text-xs text-slate-400">{warehouses.find((w) => w.id === warehouseId)?.name}</div>}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-card bg-canvas p-3">
              <span className="text-xs text-slate-500">{t("stocktakes.summary.checked")}</span>
              <b className="mt-1 block text-xl tabular-nums">{lines.length}</b>
            </div>
            <div className="rounded-card bg-ok-soft p-3">
              <span className="text-xs text-ok">{t("stocktakes.summary.matched")}</span>
              <b className="mt-1 block text-xl text-ok tabular-nums">{totals.matched}</b>
            </div>
            <div className="rounded-card bg-warn-soft p-3">
              <span className="text-xs text-warn">{t("stocktakes.summary.diff")}</span>
              <b className="mt-1 block text-xl text-warn tabular-nums">{totals.diffCount}</b>
            </div>
            <div className="rounded-card bg-canvas p-3">
              <span className="text-xs text-slate-500">{t("stocktakes.cols.diffValue")}</span>
              <b className={cn("mt-1 block text-sm tabular-nums", totals.diffValue > 0 ? "text-ok" : totals.diffValue < 0 ? "text-er" : "")}>{formatCurrency(totals.diffValue)}</b>
            </div>
          </div>

          <DocumentTimeField className="mt-4" label={t("documentTime.stocktake")} value={occurredAt} onChange={setOccurredAt} />
          <div className="mt-3">
            <Input
              value={note} onChange={(e) => setNote(e.target.value)}
              placeholder={t("orders.detail.notePlaceholder")}
              className="bg-canvas"
            />
            {error && <p className="mt-2 text-xs text-er">{error}</p>}
          </div>

          <div className="sticky bottom-(--keyboard-inset) z-10 -mx-5 mt-4 grid gap-2 bg-surface px-5 pt-3 pb-[calc(var(--bottom-safe)+0.75rem)] lg:static lg:mx-0 lg:bg-transparent lg:p-0">
            {savedResult ? (
              <div role="status" className="rounded-card border border-primary-600/20 bg-primary-600/5 p-3">
                <p className="text-sm font-semibold text-primary-700 dark:text-primary-300">
                  {t(savedResult.balanced ? "stocktakes.savedBalancedMessage" : "stocktakes.savedDraftMessage")}
                </p>
                <a href={savedResult.href} className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-card bg-primary-600 px-4 text-sm font-semibold text-white hover:brightness-110">
                  {t("stocktakes.openSavedStocktake")}
                </a>
              </div>
            ) : (
              <>
                <Button
                  type="button"
                  onClick={() => submit(true)} disabled={!!busy || lines.length === 0}
                  loading={busy === "balance"}
                  block
                >
                  {busy !== "balance" && <Check className="h-4 w-4" />}
                  {t("stocktakes.complete")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => submit(false)} disabled={!!busy || lines.length === 0}
                  loading={busy === "draft"}
                  block
                >
                  {busy !== "draft" && <Save className="h-4 w-4" />}
                  {t("stocktakes.saveDraft")}
                </Button>
              </>
            )}
          </div>
        </aside>
      </div>

      <AiQuickActionModal
        open={aiQuickOpen}
        title={t("aiQuick.stock.create_stocktake.sessionTitle")}
        description={t("aiQuick.stock.create_stocktake.description")}
        placeholder={t("aiQuick.stock.create_stocktake.placeholder")}
        submitLabel={t("aiQuick.stock.create_stocktake.submit")}
        applyLabel={t("aiQuick.stock.create_stocktake.apply")}
        preset="create_stocktake"
        surface="web"
        acceptedIntents={["create_stocktake", "inventory_stock_view", "report_summary"]}
        hasExistingData={lines.length > 0}
        existingDataLabel={t("stocktakes.summary.checked")}
        onClose={() => setAiQuickOpen(false)}
        onApply={applyAiPreview}
      />
    </div>
    </>
  );
}

function InlineMetric({ label, value, tone }: { label: string; value: string; tone?: "ok" | "warn" | "er" }) {
  return (
    <div className="rounded-lg bg-surface/80 px-3 py-2">
      <div className="text-[10px] font-semibold uppercase text-slate-400">{label}</div>
      <div className={cn("mt-0.5 font-mono text-sm font-bold tabular-nums", tone === "ok" && "text-ok", tone === "warn" && "text-warn", tone === "er" && "text-er")}>{value}</div>
    </div>
  );
}
