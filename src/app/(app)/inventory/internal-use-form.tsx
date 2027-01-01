"use client";

import { DocumentTimeField, documentTimePayload } from "@/components/document-time-field";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { catalogTextByFlag, legacyTextByFlag } from "@/lib/i18n/catalog-text";

import { type ReactNode, useCallback, useMemo, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Trash2, Check, Save } from "lucide-react";
import { AiQuickActionButton } from "@/components/ai-quick-actions/ai-quick-action-button";
import { AiQuickActionModal } from "@/components/ai-quick-actions/ai-quick-action-modal";
import type { AiQuickActionApplyMode } from "@/components/ai-quick-actions/types";
import { SearchableSelect } from "@/components/combobox";
import { MobileFormLineCard } from "@/components/mobile-ui";
import { ProductRecordLink } from "@/components/product-record-link";
import { isDeletedProductName } from "@/lib/products/deleted-product";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { QuantityInput } from "@/components/ui/quantity-input";
import { Select } from "@/components/ui/select";
import { createInternalUse, updateInternalUse } from "@/lib/actions/internal-use";
import { getCatalogWarehouseStock } from "@/lib/product-catalog";
import { documentLineSku, productUnitCodes } from "@/lib/product-unit-projection";
import { withListFilters } from "@/lib/list-return-navigation";
import { Routes } from "@/lib/routes";
import { formatCurrency, formatNumber, cn } from "@/lib/utils";
import type { AiActionPreview } from "@/lib/ai/actions";
import { useProductCatalog } from "@/components/product-catalog-provider";
import { catalogItemToPurchaseProduct } from "@/lib/inventory/product-catalog-adapter";
import type { InternalUseWarehouse } from "@/lib/inventory/internal-use-warehouse";
import type { PurchaseProductRow } from "@/lib/data/inventory";

import { internalUseReasonLabel } from "@/lib/inventory/internal-use-reason";
import type { InternalUseIssueRow } from "@/lib/data/internal-use";
import { ProductSearchPicker } from "@/components/product-search/product-search-picker";
import { ProductSearchResultLayout, ProductSearchStockLabel, productSearchMetaClass, productSearchNameClass, productSearchPriceClass } from "@/components/product-search/product-search-layout";
import { ProductSearchThumbnail } from "@/components/product-search/product-search-thumbnail";
import { setSelectedProductQuantity } from "@/components/product-search/product-search-state";
import { expandProductSearchUnitResults, rankProductSearchUnitResults } from "@/lib/pos/search-unit-results";
import { replaceOrFoldLine } from "@/lib/products/document-line-unit";
import { isCatalogProductSellable } from "@/lib/pos/product-catalog-adapter";
import { unitResultScanFields } from "@/lib/scan-match";

const DEPARTMENTS = [
  "kitchen", "office", "marketing", "management", "security", "maintenance",
] as const;
const REASONS = [
  "staff_meal", "supplies", "sample", "display", "cleaning", "training", "other",
] as const;

type Line = {
  key: string; productId: string; sku: string; productName: string; baseUnit: string; costPrice: number;
  units: { name: string; mult: number }[]; unitName: string; unitMultiplier: number; quantity: number; unitCost: number;
};

export function InternalUseForm({ warehouse, initial, canCompletePending = false }: { warehouse: InternalUseWarehouse | null; initial?: InternalUseIssueRow; canCompletePending?: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const L = locale === "vi";
  const catalog = useProductCatalog();
  const [pending, start] = useTransition();
  const submitInFlightRef = useRef(false);

  const [documentDate] = useState(() => (initial ? new Date(initial.createdAt) : new Date()).toLocaleDateString("vi-VN"));
  const [department, setDepartment] = useState(initial?.department ?? "");
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [occurredAt, setOccurredAt] = useState("");
  const [lines, setLines] = useState<Line[]>(() => initial?.items.map((item) => {
    const product = catalog.products.find((p) => p.id === item.productId);
    const multiplier = Number(item.unitMultiplier);
    const units = product ? [{ name: product.baseUnit, mult: 1 }, ...catalogItemToPurchaseProduct(product).units.map((u) => ({ name: u.unitName, mult: Number(u.multiplier) }))] : [];
    return { key: item.id, productId: item.productId, sku: item.sku ?? "", productName: item.productName, baseUnit: product?.baseUnit ?? item.unitName, costPrice: Number(item.unitCost) / multiplier, units: [{ name: item.unitName, mult: multiplier }, ...units.filter((u) => u.name !== item.unitName)], unitName: item.unitName, unitMultiplier: multiplier, quantity: Number(item.quantity), unitCost: Number(item.unitCost) };
  }) ?? []);
  const [q, setQ] = useState("");
  const [toast, setToast] = useState("");
  const [savedResult, setSavedResult] = useState<{ href: string; message: string } | null>(null);
  const [aiQuickOpen, setAiQuickOpen] = useState(false);

  const deptOpts: { value: string; label: string }[] = DEPARTMENTS.map((value) => ({ value, label: catalogTextByFlag(L, `inventory.internalUse.departments.${value}`) }));
  const reasonOpts: { value: string; label: string }[] = REASONS.map((value) => ({ value, label: catalogTextByFlag(L, `inventory.internalUse.reasons.${value}`) }));
  if (department && !deptOpts.some((o) => o.value === department)) deptOpts.push({ value: department, label: department });
  if (reason && !reasonOpts.some((o) => o.value === reason)) reasonOpts.push({ value: reason, label: internalUseReasonLabel(reason, locale) });
  const labelOf = (opts: { value: string; label: string }[], v: string) => opts.find((o) => o.value === v)?.label ?? v;

  const totalCost = useMemo(() => lines.reduce((s, l) => s + l.unitCost * l.quantity, 0), [lines]);
  const warehouseStock = useMemo(() => {
    if (!warehouse) return new Map<string, number>();
    return new Map(catalog.products.map((product) => [
      product.id,
      getCatalogWarehouseStock(product, warehouse.id),
    ]));
  }, [catalog.products, warehouse]);

  const catalogProductsById = useMemo(
    () => new Map(catalog.products.map((product) => [product.id, product] as const)),
    [catalog.products],
  );
  const lineSku = (line: Line) => {
    const product = catalogProductsById.get(line.productId);
    return product ? documentLineSku(product, line.unitName) : line.sku;
  };

  const browseProducts = useMemo(
    () => catalog.products.filter((product) => product.isStockManaged && isCatalogProductSellable(product)),
    [catalog.products],
  );
  const browseSearchResults = useMemo(
    () => expandProductSearchUnitResults(browseProducts),
    [browseProducts],
  );
  const searchProducts = useCallback(
    (query: string) => rankProductSearchUnitResults(expandProductSearchUnitResults(catalog.search(query, { stockManagedOnly: true, limit: catalog.products.length })), query, productDisplayName),
    [catalog],
  );

  function addItem(p: PurchaseProductRow, unitName = p.baseUnit) {
    const cost = Number(p.costPrice);
    const units = [{ name: p.baseUnit, mult: 1 }, ...p.units.map((u) => ({ name: u.unitName, mult: Number(u.multiplier) }))];
    const unit = units.find((candidate) => candidate.name === unitName) ?? units[0];
    setLines((ls) => {
      // Each unit of a product is its own line.
      const existing = ls.find((line) => line.productId === p.id && line.unitName === unit.name);
      if (existing) return [existing, ...ls.filter((line) => line !== existing)];
      return [{ key: `${p.id}-${Date.now()}`, productId: p.id, sku: p.sku, productName: productDisplayName(p), baseUnit: p.baseUnit, costPrice: cost, units, unitName: unit.name, unitMultiplier: unit.mult, quantity: 1, unitCost: Math.round(cost * unit.mult) }, ...ls];
    });
    // Keep the query and results open, so several products or units can be added from one search.
  }

  async function applyAiPreview(preview: AiActionPreview, applyMode: AiQuickActionApplyMode) {
    const payload = preview.action?.payload && typeof preview.action.payload === "object" ? preview.action.payload as Record<string, unknown> : {};
    const itemRows = Array.isArray(payload.items)
      ? payload.items.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)))
      : [];
    const lookups = [
      typeof payload.sku === "string" || typeof payload.productName === "string"
        ? { sku: payload.sku, productName: payload.productName, text: payload.text, quantity: payload.quantity }
        : null,
      ...itemRows,
    ].filter((item): item is Record<string, unknown> => Boolean(item));
    const found: PurchaseProductRow[] = [];
    for (const item of lookups) {
      const query = [item.sku, item.productName, item.text].find((value) => typeof value === "string" && value.trim()) as string | undefined;
      if (!query) continue;
      const rows = catalog.search(query, { stockManagedOnly: true, limit: 30 })
        .map(catalogItemToPurchaseProduct);
      const product = rows.find((row) => row.sku.toLowerCase() === query.toLowerCase()) ?? rows[0];
      if (product && !found.some((row) => row.id === product.id)) found.push(product);
    }
    if (found.length === 0) {
      const query = [lookups[0]?.sku, lookups[0]?.productName, lookups[0]?.text].find((value) => typeof value === "string" && value.trim()) as string | undefined;
      if (query) setQ(query);
      return;
    }
    setLines((current) => {
      const base = applyMode === "replace" ? [] : current;
      const additions: Line[] = [];
      for (const product of found) {
        if (base.some((line) => line.productId === product.id) || additions.some((line) => line.productId === product.id)) continue;
        const cost = Number(product.costPrice);
        const units = [{ name: product.baseUnit, mult: 1 }, ...product.units.map((u) => ({ name: u.unitName, mult: Number(u.multiplier) }))];
        additions.push({
          key: `${product.id}-${Date.now()}-${additions.length}`,
          productId: product.id,
          sku: product.sku,
          productName: productDisplayName(product),
          baseUnit: product.baseUnit,
          costPrice: cost,
          units,
          unitName: product.baseUnit,
          unitMultiplier: 1,
          quantity: 1,
          unitCost: cost,
        });
      }
      return [...additions, ...base];
    });
  }
  const upd = (key: string, patch: Partial<Line>) => setLines((ls) => patch.quantity == null
    ? ls.map((line) => line.key === key ? { ...line, ...patch } : line)
    : setSelectedProductQuantity(
        ls,
        patch.quantity,
        (line) => line.key === key,
        (line, quantity) => ({ ...line, ...patch, quantity }),
      ));
  const changeUnit = (l: Line, name: string) => {
    const u = l.units.find((x) => x.name === name) ?? l.units[0];
    const next = { ...l, unitName: u.name, unitMultiplier: u.mult, unitCost: Math.round(l.costPrice * u.mult) };
    setLines((ls) => replaceOrFoldLine(ls, l, next, (item) =>
      item.productId === next.productId && item.unitName === next.unitName && item.unitCost === next.unitCost));
  };

  function submit(intent?: "draft" | "complete") {
    if (lines.length === 0 || pending || submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    let savedSuccessfully = false;
    start(async () => {
      const payload = {
        intent,
        warehouseId: warehouse?.id,
        department: department ? labelOf(deptOpts, department) : undefined,
        reason: reason ? (initial?.reason === reason ? reason : labelOf(reasonOpts, reason)) : undefined,
        note: note || undefined,
        occurredAt: documentTimePayload(occurredAt),
        items: lines.map((l) => ({ productId: l.productId, productName: l.productName, unitName: l.unitName, unitMultiplier: l.unitMultiplier, quantity: l.quantity, unitCost: l.unitCost })),
      };
      try {
      const res = await (initial ? updateInternalUse(initial.id, payload) : createInternalUse(payload));
      if (res.ok) {
        savedSuccessfully = true;
        void catalog.refresh();
        // Editing returns to the list the user came from; new records show unfiltered.
        const destination = initial ? withListFilters(Routes.internalUseDetail(res.data.id)) : Routes.internalUseDetail(res.data.id);
        setSavedResult({
          href: destination,
          message: intent === "draft" ? t("internalUse.savedDraft") : t("internalUse.submitted"),
        });
        // A client-side push right after the save can be dropped, leaving the
        // saved form on screen; load the document directly, as the receipt form does.
        window.location.assign(destination);
      } else {
        setToast(t(res.error as never));
        setTimeout(() => setToast(""), 3500);
      }
      } catch {
        if (!savedSuccessfully) setToast("Không thể lưu phiếu. Vui lòng thử lại.");
      }
      finally {
        if (!savedSuccessfully) submitInFlightRef.current = false;
      }
    });
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-visible lg:overflow-hidden">
      <section className="flex-1 min-w-0 min-h-[420px] lg:min-h-0 flex flex-col p-3 sm:p-4">
            <div className="relative mb-3">
              <div className="flex gap-2">
                <ProductSearchPicker
                  query={q}
                  onQueryChange={setQ}
                  browseItems={browseSearchResults}
                  loadItems={searchProducts}
                  itemKey={(result) => `${result.product.id}:${result.unitName ?? "variants"}`}
              scan={unitResultScanFields}
                  onSelect={(result) => addItem(catalogItemToPurchaseProduct(result.product), result.unitName ?? result.product.baseUnit)}
                  isItemSelected={(result) => lines.some((line) =>
                    line.productId === result.product.id && line.unitName === (result.unitName ?? result.product.baseUnit),
                  )}
                  keepOpenOnSelect
                  placeholder={t("internalUse.searchProduct")}
                  mobileFullScreen={{
                    title: t("mobile.pos.productSearchTitle"),
                    subtitle: t("mobile.pos.productSearchSubtitle"),
                    backLabel: t("common.back"),
                    doneLabel: t("mobile.invoices.selectDone"),
                    selectedCount: lines.length,
                  }}
                  emptyMessage={t("common.noResults")}
                  loadingMessage={t("common.loading")}
                  unavailableMessage={t("common.error")}
                  closeLabel={t("common.close")}
                  catalogStatus={catalog.status === "loading" ? "loading" : catalog.status === "unavailable" ? "unavailable" : "ready"}
                  className="flex-1"
                  renderItem={(result, { selected }) => {
                    const { product, unitName, alternateUnit } = result;
                    const selectedUnit = unitName ?? product.baseUnit;
                    const line = lines.find((item) => item.productId === product.id && item.unitName === selectedUnit);
                    const stock = warehouse ? getCatalogWarehouseStock(product, warehouse.id) : Number(product.warehouseStock.reduce((sum, row) => sum + Number(row.quantity), 0));
                    const multiplier = Number(alternateUnit?.multiplier) || 1;
                    return (
                      <ProductSearchResultLayout
                        selected={selected}
                        leading={<ProductSearchThumbnail product={product} />}
                        summary={<>
                          <div className={productSearchNameClass}>{productDisplayName(product)} · {selectedUnit}</div>
                          <div className={cn(productSearchMetaClass, "font-mono")}>{productUnitCodes(product, alternateUnit ?? undefined).sku}</div>
                          {product.isStockManaged && <ProductSearchStockLabel
                            quantity={stock}
                            unit={selectedUnit}
                            unitMultiplier={multiplier}
                            label={warehouse ? t("pos.stockLabel") : t("products.variants.totalStock")}
                            location={warehouse?.name}
                          />}
                        </>}
                        price={<span className={productSearchPriceClass}>{formatCurrency(Number(product.costPrice ?? 0) * multiplier)}/{selectedUnit}</span>}
                        controls={line ? (
                          <div onClick={(event) => event.stopPropagation()}>
                            <QuantityInput
                              size="sm"
                              className="w-[8.25rem] max-lg:w-[124px]"
                              min={0}
                              value={line.quantity}
                              onChange={(quantity) => upd(line.key, { quantity })}
                              inputLabel={t("common.productQuantity", { product: product.name })}
                            />
                          </div>
                        ) : undefined}
                      />
                    );
                  }}
                />
                <AiQuickActionButton onClick={() => setAiQuickOpen(true)} label={t("aiQuick.internalUse.open")} className="h-11 w-12" />
              </div>
            </div>

          <div className="grid grid-cols-2 gap-2 border-b border-border-soft bg-canvas/45 px-4 py-3 text-xs sm:grid-cols-4">
            <FormMetric label={t("internalUse.cols.items")} value={String(lines.length)} />
            <FormMetric label={t("internalUse.qty")} value={String(lines.reduce((sum, line) => sum + line.quantity, 0))} />
            <FormMetric label={t("internalUse.totalCost")} value={formatCurrency(totalCost)} tone="primary" />
            <FormMetric label={t("internalUse.statusLabel")} value={t(initial?.status === "approved" ? "internalUse.status.approved" : initial?.status === "pending" ? "internalUse.status.pending" : "internalUse.status.draft")} tone="ok" />
          </div>

          <div className="flex-1 min-h-[320px] overflow-visible bg-surface border border-border rounded-card lg:overflow-auto">
            <div className="space-y-2 p-3 lg:hidden">
              {lines.map((l) => {
                const availableStock = warehouseStock.get(l.productId);
                return (
                  <MobileFormLineCard
                    key={l.key}
                    title={(
                      <ProductRecordLink productId={l.productId} unitName={l.unitName} deleted={isDeletedProductName(l.productName)} newTab className="inline-flex min-h-11 min-w-11 max-w-full items-center font-semibold" linkClassName="text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
                        <span className="min-w-0 break-words">{l.productName}</span>
                      </ProductRecordLink>
                    )}
                    subtitle={lineSku(l)}
                    amount={formatCurrency(l.unitCost * l.quantity)}
                    actions={(
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => setLines((current) => current.filter((item) => item.key !== l.key))}
                        className="min-h-11 text-er"
                      >
                        <Trash2 className="h-4 w-4" />
                        {t("common.delete")}
                      </Button>
                    )}
                  >
                    <div className="grid grid-cols-2 gap-3">
                      {warehouse && availableStock != null && (
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-slate-500">{t("products.expand.cols.stock")}</div>
                          <div className="flex h-11 items-center rounded-md bg-canvas px-3 text-sm font-semibold tabular-nums">
                            {formatNumber(availableStock)} {l.baseUnit}
                          </div>
                        </div>
                      )}
                      <div className="col-span-2 space-y-1 text-xs font-semibold text-slate-500">
                        <span>{t("internalUse.qty")}</span>
                        <QuantityInput
                          min={0}
                          value={l.quantity}
                          onChange={(quantity) => upd(l.key, { quantity })}
                          touchTargets
                          decrementLabel={t("common.decreaseProductQuantity", { product: l.productName })}
                          inputLabel={t("common.productQuantity", { product: l.productName })}
                          incrementLabel={t("common.increaseProductQuantity", { product: l.productName })}
                          className="min-h-11"
                        />
                      </div>
                      <div className="space-y-1 text-xs font-semibold text-slate-500">
                        <span>{t("internalUse.unit")}</span>
                        <Select
                          aria-label={t("internalUse.unit")}
                          value={l.unitName}
                          onChange={(event) => changeUnit(l, event.target.value)}
                          options={l.units.map((unit) => ({ value: unit.name, label: `${unit.name}${unit.mult > 1 ? ` (×${unit.mult})` : ""}` }))}
                          className="h-11 bg-canvas"
                        />
                      </div>
                      <div className="space-y-1 text-xs font-semibold text-slate-500">
                        <span>{t("internalUse.unitCost")}</span>
                        <div aria-label={t("internalUse.unitCost")} className="flex h-11 items-center justify-end rounded-md bg-canvas px-3 font-mono text-sm text-slate-700 dark:text-slate-200">
                          {formatCurrency(l.unitCost)}
                        </div>
                      </div>
                    </div>
                  </MobileFormLineCard>
                );
              })}
            </div>
            <div className="hidden lg:block">
              <table className="w-full min-w-[1080px] table-fixed text-sm">
              <colgroup>
                <col className="w-14" />
                <col className="w-28" />
                <col className="w-60" />
                <col className="w-28" />
                <col className="w-24" />
                <col className="w-30" />
                <col className="w-32" />
                <col className="w-14" />
              </colgroup>
              <thead>
                <tr className="border-b border-border-soft bg-canvas text-left text-xs font-semibold text-slate-600">
                  <th className="px-3 py-3 text-center">{t("internalUse.cols.no")}</th>
                  <th className="px-3 py-3">{t("internalUse.cols.sku")}</th>
                  <th className="px-3 py-3">{t("internalUse.cols.product")}</th>
                  <th className="px-3 py-3">{t("internalUse.unit")}</th>
                  <th className="px-3 py-3 text-right">{t("internalUse.qty")}</th>
                  <th className="px-3 py-3 text-right">{t("internalUse.unitCost")}</th>
                  <th className="px-3 py-3 text-right">{t("internalUse.lineTotal")}</th>
                  <th className="sticky right-0 bg-canvas" />
                </tr>
              </thead>
              {lines.length > 0 && (
                <tbody>
                  {lines.map((l, index) => (
                    <tr key={l.key} className="border-b border-border-soft transition hover:bg-surface-2/70">
                      <td className="px-3 py-3 text-center font-mono text-slate-500">{index + 1}</td>
                      <td className="px-3 py-3 font-mono text-primary-600">{lineSku(l)}</td>
                      <td className="px-3 py-3">
                        {/* New tab: opening the product must not lose the unsaved slip. */}
                        <ProductRecordLink productId={l.productId} unitName={l.unitName} deleted={isDeletedProductName(l.productName)} newTab className="font-semibold" linkClassName="text-primary-600 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500">
                          {l.productName}
                        </ProductRecordLink>
                      </td>
                      <td className="px-3 py-2">
                        <Select
                          value={l.unitName}
                          onChange={(e) => changeUnit(l, e.target.value)}
                          size="sm"
                          options={l.units.map((u) => ({ value: u.name, label: `${u.name}${u.mult > 1 ? ` (×${u.mult})` : ""}` }))}
                          className="bg-canvas"
                        />
                      </td>
                      <td className="px-3 py-2"><QuantityInput min={0} value={l.quantity} onChange={(quantity) => upd(l.key, { quantity })} size="sm" className="w-28" /></td>
                      <td className="px-3 py-3 text-right font-mono text-slate-700 dark:text-slate-200">{formatCurrency(l.unitCost)}</td>
                      <td className="px-3 py-3 text-right font-mono font-bold">{formatCurrency(l.unitCost * l.quantity)}</td>
                      <td className="sticky right-0 bg-surface px-3 py-2 text-right shadow-[-10px_0_18px_rgba(15,23,42,0.04)]">
                        <button type="button" aria-label={t("common.delete")} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-er-soft hover:text-er active:scale-[0.98]">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              )}
              </table>
            </div>
          </div>
      </section>

      <aside className="w-full lg:w-[390px] shrink-0 bg-surface border-t lg:border-t-0 lg:border-l border-border flex flex-col p-3 sm:p-4 gap-3 overflow-visible lg:overflow-auto">
          <DocumentTimeField
            className="mb-5"
            label={t("documentTime.internalUse")}
            value={occurredAt}
            placeholder={initial ? documentDate : undefined}
            onChange={setOccurredAt}
          />

          <div className="space-y-4 text-sm">
            <PanelRow label={t("internalUse.autoCodeLabel")}><span className="rounded-lg border border-border-soft bg-canvas px-3 py-2 font-semibold text-slate-400">{initial?.code ?? t("internalUse.autoCode")}</span></PanelRow>
            <PanelRow label={t("internalUse.statusLabel")}><span className="font-semibold">{t(initial?.status === "approved" ? "internalUse.status.approved" : initial?.status === "pending" ? "internalUse.status.pending" : "internalUse.status.draft")}</span></PanelRow>
            <PanelRow label={t("internalUse.reason")}><SearchableSelect options={reasonOpts} value={reason} onChange={setReason} placeholder={t("internalUse.reasonPlaceholder")} /></PanelRow>
            <PanelRow label={t("internalUse.department")}><SearchableSelect options={deptOpts} value={department} onChange={setDepartment} placeholder={t("internalUse.departmentPlaceholder")} /></PanelRow>
            <PanelRow label={t("internalUse.totalCost")}><span className="font-mono text-lg font-extrabold text-primary-700">{formatCurrency(totalCost)}</span></PanelRow>
          </div>

          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("internalUse.notePlaceholder")}
            className="mt-6 min-h-28 bg-canvas"
          />

          <div className="sticky bottom-(--keyboard-inset) z-10 -mx-3 mt-auto grid grid-cols-2 gap-3 bg-surface px-3 pt-6 pb-[calc(var(--bottom-safe)+0.75rem)] lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:pb-0">
            {savedResult ? (
              <div role="status" className="col-span-2 w-full rounded-card border border-primary-600/20 bg-primary-600/5 p-3">
                <p className="text-sm font-semibold text-primary-700 dark:text-primary-300">{savedResult.message}</p>
                <a href={savedResult.href} className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-card bg-primary-600 px-4 text-sm font-semibold text-white hover:brightness-110">
                  {t("internalUse.openSaved")}
                </a>
              </div>
            ) : (
              <>
                {initial?.status !== "approved" && <Button type="button" variant="outline" size="lg" disabled={pending || lines.length === 0} loading={pending} onClick={() => submit("draft")} block>
                  {!pending && <Save className="h-4 w-4" />}
                  {t("stocktakes.saveDraft")}
                </Button>}
                {(initial?.status !== "pending" || canCompletePending) && <Button type="button" size="lg" disabled={pending || lines.length === 0} loading={pending} onClick={() => submit("complete")} block>
                  {!pending && <Check className="w-4 h-4" />}
                  {initial?.status === "approved" ? (legacyTextByFlag(L, "2320a5a3ea8c")) : t("internalUse.complete")}
                </Button>}
              </>
            )}
          </div>
      </aside>

      {toast && <div className="fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl bg-ok-soft text-ok border border-ok/25 text-sm font-semibold shadow-e2 flex items-center gap-2"><Check className="w-4 h-4" />{toast}</div>}
      <AiQuickActionModal
        open={aiQuickOpen}
        title={t("aiQuick.internalUse.title")}
        description={t("aiQuick.internalUse.description")}
        placeholder={t("aiQuick.internalUse.placeholder")}
        submitLabel={t("aiQuick.internalUse.submit")}
        applyLabel={t("aiQuick.internalUse.apply")}
        preset="create_inventory_inbound"
        surface="web"
        acceptedIntents={["create_inventory_inbound", "create_draft_purchase_order", "create_draft_purchase_order_from_restocking"]}
        hasExistingData={lines.length > 0}
        existingDataLabel={t("aiQuick.internalUse.existingData")}
        onClose={() => setAiQuickOpen(false)}
        onApply={applyAiPreview}
      />
    </div>
  );
}

function PanelRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_minmax(0,1fr)] items-center gap-3">
      <span className="font-medium text-slate-600">{label}</span>
      {children}
    </div>
  );
}

function FormMetric({ label, value, tone }: { label: string; value: string; tone?: "primary" | "ok" | "warn" }) {
  return (
    <div className="rounded-lg bg-surface/80 px-3 py-2">
      <div className="text-[10px] font-semibold uppercase text-slate-400">{label}</div>
      <div className={cn("mt-0.5 font-mono text-sm font-bold tabular-nums", tone === "primary" && "text-primary-700", tone === "ok" && "text-ok", tone === "warn" && "text-warn")}>{value}</div>
    </div>
  );
}
