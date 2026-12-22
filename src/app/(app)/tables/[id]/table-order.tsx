"use client";

import { settleAction } from "@/lib/settle-action";
import { productDisplayName } from "@/lib/products/variant-presentation";

import { Checkbox } from "@/components/ui/checkbox";
import { useCallback, useMemo, useState, useTransition, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Plus, Trash2, Loader2, Check, ChefHat, Split, X, MoveRight } from "lucide-react";
import { formatCurrency, cn } from "@/lib/utils";
import { MobileDetailHeader } from "@/components/mobile-detail-header";
import { setTableCart, checkoutTable, closeTable, sendToKitchen, moveTable } from "@/lib/actions/tables";
import { moveTableOrder, type TableMoveTarget } from "@/lib/tables/move-table-order";
import type { TableCartItem, CartModifier } from "@/lib/schemas/table";
import type { ModifierGroup } from "@/lib/data/modifiers";
import type { PosProduct } from "@/lib/data/pos";
import { useProductCatalog } from "@/components/product-catalog-provider";
import {
  isCatalogProductSellable, catalogItemToPosProduct } from "@/lib/pos/product-catalog-adapter";
import { QuantityInput } from "@/components/ui/quantity-input";
import { SplitGuestRow } from "./split-guest-row";
import { ProductSearchPicker } from "@/components/product-search/product-search-picker";
import { ProductSearchResultLayout, ProductSearchStockLabel, productSearchMetaClass, productSearchNameClass, productSearchPriceClass } from "@/components/product-search/product-search-layout";
import { ProductSearchThumbnail } from "@/components/product-search/product-search-thumbnail";
import { expandPosSearchUnitResults, rankProductSearchUnitResults } from "@/lib/pos/search-unit-results";
import { resolvePosCartUnit } from "@/lib/pos/cart-unit";
import { isProductStockManaged } from "@/lib/product-stock";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { unitResultScanFields } from "@/lib/scan-match";

type Method = "cash" | "bank_transfer" | "credit";
const METHODS: Method[] = ["cash", "bank_transfer", "credit"];
const uid = () => Math.random().toString(36).slice(2, 9);
type PosResult = PosProduct;

export function TableOrder({
  id,
  name,
  initialCart,
  modifierGroups,
  moveTargets,
}: {
  id: string;
  name: string;
  initialCart: TableCartItem[];
  modifierGroups: ModifierGroup[];
  moveTargets: TableMoveTarget[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const catalog = useProductCatalog();
  const [cart, setCart] = useState<TableCartItem[]>(initialCart);
  const [q, setQ] = useState("");
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const [picker, setPicker] = useState<{ product: PosResult; groups: ModifierGroup[]; unitName: string } | null>(null);
  const [split, setSplit] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [guests, setGuests] = useState(2);
  const [moveOpen, setMoveOpen] = useState(false);
  const moveDialogRef = useRef<HTMLElement>(null);
  useModalLayer({ open: moveOpen, onEscape: () => setMoveOpen(false), elementRef: moveDialogRef });
  const [moveTargetId, setMoveTargetId] = useState("");

  const total = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const hasUnsent = cart.some((i) => !i.sent);
  const payable = split && selected.length ? cart.filter((i) => selected.includes(i.lineId)).reduce((s, i) => s + i.unitPrice * i.quantity, 0) : total;

  function persist(next: TableCartItem[]) { setCart(next); setTableCart(id, next); }

  const stockWarehouse = catalog.snapshot?.warehouses.find((warehouse) => warehouse.isDefault)
    ?? catalog.snapshot?.warehouses[0]
    ?? null;
  const defaultWarehouseId = stockWarehouse?.id ?? null;
  const totalStockByProductId = useMemo(() => {
    const totals = new Map(catalog.products.map((product) => [
      product.id,
      product.isVariantParent
        ? 0
        : product.warehouseStock.reduce((sum, stock) => sum + Number(stock.quantity), 0),
    ]));
    for (const product of catalog.products) {
      if (product.parentProductId) {
        totals.set(product.parentProductId, (totals.get(product.parentProductId) ?? 0)
          + product.warehouseStock.reduce((sum, stock) => sum + Number(stock.quantity), 0));
      }
    }
    return totals;
  }, [catalog.products]);
  const browseProducts = useMemo(
    () => catalog.products.filter(isCatalogProductSellable).map((product) => catalogItemToPosProduct(product, catalog.products, defaultWarehouseId)),
    [catalog.products, defaultWarehouseId],
  );
  const browseSearchResults = useMemo(
    () => expandPosSearchUnitResults(browseProducts),
    [browseProducts],
  );
  const searchProducts = useCallback(
    (query: string) => rankProductSearchUnitResults(expandPosSearchUnitResults(catalog.search(query, { limit: catalog.products.length }).map((product) => catalogItemToPosProduct(product, catalog.products, defaultWarehouseId))), query, productDisplayName, { sellableOnly: true }),
    [catalog, defaultWarehouseId],
  );

  function groupsFor(categoryId: string | null) {
    return modifierGroups.filter((g) => g.categoryIds.length === 0 || (categoryId && g.categoryIds.includes(categoryId)));
  }

  function choose(p: PosResult, selectedUnitName = p.baseUnit) {
    setQ("");
    const groups = groupsFor(p.categoryId ?? null);
    if (groups.length === 0) addLine(p, [], "", selectedUnitName);
    else setPicker({ product: p, groups, unitName: selectedUnitName });
  }

  function addLine(p: PosResult, modifiers: CartModifier[], note: string, selectedUnitName = p.baseUnit) {
    const unit = resolvePosCartUnit(p.baseUnit, p.units, selectedUnitName);
    const base = Number(p.retailPrice);
    const basePrice = unit.alternateUnit?.priceOverride == null
      ? base * unit.unitMultiplier
      : Number(unit.alternateUnit.priceOverride);
    const unitPrice = basePrice + modifiers.reduce((s, m) => s + m.priceDelta, 0);
    if (modifiers.length === 0 && !note) {
      const ex = cart.findIndex((c) => c.productId === p.id && c.unitName === unit.unitName && !c.sent && c.modifiers.length === 0 && !c.note);
      if (ex >= 0) {
        const updated = { ...cart[ex], quantity: cart[ex].quantity + 1 };
        persist([updated, ...cart.slice(0, ex), ...cart.slice(ex + 1)]);
        return;
      }
    }
    persist([{ lineId: uid(), productId: p.id, productName: productDisplayName(p), unitName: unit.unitName, unitMultiplier: unit.unitMultiplier, quantity: 1, basePrice, unitPrice, modifiers, note: note || undefined, course: "asap", courseDelayMinutes: 0, sent: false }, ...cart]);
  }

  const setQty = (lineId: string, quantity: number) => {
    const c = cart.map((i) => i).filter(Boolean);
    const idx = c.findIndex((i) => i.lineId === lineId);
    if (idx < 0 || c[idx].sent) return;
    if (quantity <= 0) persist(c.filter((_, x) => x !== idx));
    else { const n = [...c]; n[idx] = { ...n[idx], quantity }; persist(n); }
  };
  const removeLine = (lineId: string) => persist(cart.filter((i) => i.lineId !== lineId));

  function send() {
    setErr("");
    const fresh = cart.filter((i) => !i.sent);
    if (fresh.length === 0) return;
    start(async () => {
      const res = await settleAction(sendToKitchen(id));
      if (!res.ok) { setErr(t(res.error as never)); return; }
      printTicket(name, fresh, t);
      setCart((c) => c.map((i) => (i.sent ? i : { ...i, sent: true })));
    });
  }

  function pay(method: Method) {
    setErr("");
    const lineIds = split && selected.length ? selected : undefined;
    start(async () => {
      const res = await settleAction(checkoutTable(id, method, lineIds));
      if (res.ok) {
        void catalog.refresh();
        router.push("/tables");
      }
      else setErr(t(res.error as never));
    });
  }
  function close() { start(async () => { await settleAction(closeTable(id)); router.push("/tables"); }); }
  function moveOrder() {
    if (!moveTargetId) return;
    setErr("");
    start(async () => {
      const result = await moveTableOrder(id, moveTargetId, moveTable);
      if (!result.ok) {
        setErr(t(result.error as never));
        return;
      }
      router.push(`/tables/${moveTargetId}`);
    });
  }

  function toggleSelect(lineId: string) { setSelected((s) => (s.includes(lineId) ? s.filter((x) => x !== lineId) : [...s, lineId])); }

  return (
    <div className="p-4 sm:p-6">
      <MobileDetailHeader
        backHref="/tables"
        backLabel={t("common.back")}
        title={name}
        actions={(
          <>
            <button
              onClick={() => { setErr(""); setMoveTargetId(""); setMoveOpen(true); }}
              disabled={pending || moveTargets.length === 0}
              title={moveTargets.length === 0 ? t("tables.noMoveTargets") : t("tables.move")}
              aria-label={moveTargets.length === 0 ? t("tables.noMoveTargets") : t("tables.move")}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-500 hover:bg-surface-2 disabled:opacity-50"
            >
              <MoveRight className="h-4 w-4" />
              {t("tables.move")}
            </button>
            <button onClick={close} disabled={pending} className="min-h-11 rounded-xl px-3 text-xs font-semibold text-slate-500 hover:bg-er-soft hover:text-er min-w-11">{t("tables.close")}</button>
          </>
        )}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4">
        <div>
          <ProductSearchPicker
            query={q}
            onQueryChange={setQ}
            browseItems={browseSearchResults}
            loadItems={searchProducts}
            itemKey={(result) => `${result.product.id}:${result.unitName ?? "variants"}`}
              scan={unitResultScanFields}
            onSelect={(result) => choose(result.product, result.unitName ?? result.product.baseUnit)}
            isItemSelected={(result) => cart.some((line) =>
              line.productId === result.product.id && line.unitName === (result.unitName ?? result.product.baseUnit) && !line.sent,
            )}
            placeholder={t("pos.searchPlaceholder")}
            mobileFullScreen={{
              title: t("mobile.pos.productSearchTitle"),
              subtitle: t("mobile.pos.productSearchSubtitle"),
              backLabel: t("common.back"),
              doneLabel: t("mobile.invoices.selectDone"),
              selectedCount: cart.length,
            }}
            emptyMessage={t("pos.noSearchResults")}
            loadingMessage={t("common.loading")}
            unavailableMessage={t("common.error")}
            closeLabel={t("common.close")}
            catalogStatus={catalog.status === "loading" ? "loading" : catalog.status === "unavailable" ? "unavailable" : "ready"}
            className="mb-3 w-full max-w-md"
            renderItem={(result, { selected }) => {
              const { product, unitName, alternateUnit } = result;
              const selectedUnit = unitName ?? product.baseUnit;
              const stockManaged = isProductStockManaged(product.categoryName, product.productKind);
              const stock = defaultWarehouseId
                ? product.stock
                : totalStockByProductId.get(product.id) ?? 0;
              const line = cart.find((item) => item.productId === product.id && item.unitName === selectedUnit && !item.sent && item.modifiers.length === 0 && !item.note);
              const multiplier = Number(alternateUnit?.multiplier) || 1;
              const unitPrice = alternateUnit?.priceOverride == null
                ? Number(product.retailPrice) * multiplier
                : Number(alternateUnit.priceOverride);
              return (
              <ProductSearchResultLayout
                selected={selected}
                leading={<ProductSearchThumbnail product={product} />}
                  summary={<>
                    <div className={productSearchNameClass}>{productDisplayName(product)}{unitName == null ? "" : ` · ${selectedUnit}`}</div>
                    <div className={cn(productSearchMetaClass, "font-mono")}>{product.sku}</div>
                    {stockManaged && <ProductSearchStockLabel
                      quantity={stock}
                      unit={selectedUnit}
                      unitMultiplier={multiplier}
                      label={defaultWarehouseId ? t("pos.stockLabel") : t("products.variants.totalStock")}
                      location={stockWarehouse?.name}
                    />}
                  </>}
                price={<span className={productSearchPriceClass}>{formatCurrency(unitPrice)}/{selectedUnit}</span>}
                controls={selected && line ? (
                  <div onClick={(event) => event.stopPropagation()}>
                    <QuantityInput size="sm" className="w-[8.25rem] max-lg:w-[124px]" min={0} value={line.quantity} onChange={(quantity) => setQty(line.lineId, quantity)} inputLabel={t("common.productQuantity", { product: product.name })} />
                  </div>
                  ) : undefined}
              />
              );
            }}
          />
        </div>

        <div className="bg-surface border border-border rounded-card shadow-e1 flex flex-col self-start">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <span className="font-bold text-sm">{t("tables.order")}</span>
            {cart.length > 0 && (
              <button onClick={() => { setSplit((s) => !s); setSelected([]); }} aria-pressed={split} className={cn("inline-flex min-h-11 items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold min-w-11", split ? "bg-primary-600 text-white" : "text-slate-500 hover:bg-surface-2")}><Split className="w-3.5 h-3.5" />{t("tables.split")}</button>
            )}
          </div>

          {cart.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-400">{t("tables.emptyCart")}</p>
          ) : (
            <div className="divide-y divide-border-soft max-h-[46vh] overflow-auto">
              {cart.map((c) => (
                <div key={c.lineId} className="flex flex-wrap items-start gap-2 px-3 py-2.5 text-sm">
                  {split && (
                    <label className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-surface-2">
                      <span className="sr-only">{c.productName}</span>
                      <Checkbox checked={selected.includes(c.lineId)} onChange={() => toggleSelect(c.lineId)} className="size-5" />
                    </label>
                  )}
                  <div className="min-w-[8rem] flex-1">
                    <div className="font-medium truncate flex items-center gap-1.5">{c.productName} · {c.unitName}{c.sent && <ChefHat className="w-3 h-3 text-ok shrink-0" />}</div>
                    {c.modifiers.length > 0 && <div className="text-[11px] text-slate-400 truncate">{c.modifiers.map((m) => m.label).join(", ")}</div>}
                    {c.note && <div className="text-[11px] text-warn truncate">“{c.note}”</div>}
                    <div className="text-xs text-slate-400 font-mono">{formatCurrency(c.unitPrice)}</div>
                  </div>
                  {c.sent ? (
                    <span className="grid h-11 w-11 place-items-center text-center font-mono">{c.quantity}</span>
                  ) : (
                    <div className="ml-auto flex shrink-0 items-center gap-1">
                      <QuantityInput
                        min={0}
                        value={c.quantity}
                        onChange={(quantity) => setQty(c.lineId, quantity)}
                        size="sm"
                        touchTargets
                        decrementLabel={t("common.decreaseProductQuantity", { product: c.productName })}
                        inputLabel={t("common.productQuantity", { product: c.productName })}
                        incrementLabel={t("common.increaseProductQuantity", { product: c.productName })}
                        className="w-[132px]"
                      />
                      <button onClick={() => removeLine(c.lineId)} aria-label={`${t("common.delete")} ${c.productName}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-er-soft hover:text-er"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="px-4 py-3 border-t border-border">
            <button onClick={send} disabled={pending || !hasUnsent} className="mb-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] border border-primary-600 px-3 py-2.5 text-sm font-semibold text-primary-700 disabled:opacity-40 dark:text-primary-300">
              {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChefHat className="w-4 h-4" />}{t("tables.sendKitchen")}
            </button>

            {split ? (
              <>
                <div className="flex items-center justify-between text-sm mb-2"><span className="text-slate-500">{t("tables.selectedTotal")}</span><span className="font-mono font-bold">{formatCurrency(payable)}</span></div>
                <SplitGuestRow
                  label={t("tables.guests")}
                  amount={`${formatCurrency(Math.ceil(payable / guests))}/${t("tables.perGuest")}`}
                  quantityControl={(
                    <QuantityInput
                      min={0}
                      value={guests}
                      onChange={setGuests}
                      size="sm"
                      touchTargets
                      decrementLabel={t("common.decreaseProductQuantity", { product: t("tables.guests") })}
                      inputLabel={t("tables.guests")}
                      incrementLabel={t("common.increaseProductQuantity", { product: t("tables.guests") })}
                      className="w-[132px]"
                    />
                  )}
                />
              </>
            ) : (
              <div className="flex justify-between font-bold mb-3"><span>{t("pos.total")}</span><span className="font-mono">{formatCurrency(total)}</span></div>
            )}

            {err && <p className="text-xs text-er mb-2">{err}</p>}
            <div className="grid grid-cols-3 gap-2">
              {METHODS.map((m) => (
                <button key={m} disabled={pending || cart.length === 0 || (split && selected.length === 0)} onClick={() => pay(m)} className="inline-flex min-h-14 flex-col items-center justify-center gap-1 rounded-[10px] bg-primary-600 px-2 py-2.5 text-xs font-semibold text-white disabled:opacity-50 min-w-11">
                  {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}{t(`pos.payMethods.${m}` as never)}
                </button>
              ))}
            </div>
            {split && <p className="text-[11px] text-slate-400 mt-2 text-center">{t("tables.splitHint")}</p>}
          </div>
        </div>
      </div>

      {picker && <ModifierPicker product={picker.product} unitName={picker.unitName} groups={picker.groups} onCancel={() => setPicker(null)} onConfirm={(mods, note) => { addLine(picker.product, mods, note, picker.unitName); setPicker(null); }} />}
      {moveOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-3 sm:p-4" onClick={() => setMoveOpen(false)}>
          <section ref={moveDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-table-title"
            className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-auto rounded-card bg-surface shadow-e2"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3">
              <div className="min-w-0">
                <h2 id="move-table-title" className="font-bold">{t("tables.moveTitle")}</h2>
                <p className="mt-0.5 text-xs text-slate-500">{t("tables.moveHint")}</p>
              </div>
              <button onClick={() => setMoveOpen(false)} aria-label={t("common.close")} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-surface-2"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid gap-2 p-4">
              {moveTargets.map((target) => {
                const selectedTarget = moveTargetId === target.id;
                return (
                  <button
                    key={target.id}
                    type="button"
                    aria-pressed={selectedTarget}
                    onClick={() => setMoveTargetId(target.id)}
                    className={cn(
                      "flex min-h-11 min-w-11 items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm",
                      selectedTarget ? "border-primary-600 bg-primary-50 text-primary-700 dark:bg-primary-950/30 dark:text-primary-200" : "border-border hover:bg-surface-2",
                    )}
                  >
                    <span className="font-semibold">{target.name}</span>
                    {target.zone && <span className="text-xs text-slate-400">{target.zone}</span>}
                  </button>
                );
              })}
            </div>
            {err && <p className="px-4 pb-2 text-sm text-er">{err}</p>}
            <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:py-3">
              <button onClick={() => setMoveOpen(false)} className="min-h-11 rounded-full border border-border px-4 text-sm hover:bg-surface-2 min-w-11">{t("common.cancel")}</button>
              <button onClick={moveOrder} disabled={pending || !moveTargetId} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary-600 px-4 text-sm font-semibold text-white disabled:opacity-50 min-w-11">
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoveRight className="h-4 w-4" />}
                {t("tables.moveConfirm")}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function ModifierPicker({ product, unitName, groups, onCancel, onConfirm }: { product: PosResult; unitName: string; groups: ModifierGroup[]; onCancel: () => void; onConfirm: (mods: CartModifier[], note: string) => void }) {
  const t = useTranslations();
  const [sel, setSel] = useState<Record<string, string[]>>({});
  const pickerDialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({ onEscape: onCancel, elementRef: pickerDialogRef });
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");

  function pick(g: ModifierGroup, optId: string) {
    setSel((s) => {
      const cur = s[g.id] ?? [];
      if (g.multi) return { ...s, [g.id]: cur.includes(optId) ? cur.filter((x) => x !== optId) : [...cur, optId] };
      return { ...s, [g.id]: cur.includes(optId) ? [] : [optId] };
    });
  }

  function confirm() {
    for (const g of groups) if (g.required && !(sel[g.id]?.length)) { setErr(t("modifiers.requiredErr", { name: g.name })); return; }
    const mods: CartModifier[] = [];
    for (const g of groups) for (const id of sel[g.id] ?? []) {
      const o = g.options.find((x) => x.id === id);
      if (o) mods.push({ label: o.label, priceDelta: o.priceDelta });
    }
    onConfirm(mods, note.trim());
  }

  const extra = groups.reduce((s, g) => s + (sel[g.id] ?? []).reduce((a, id) => a + (g.options.find((o) => o.id === id)?.priceDelta ?? 0), 0), 0);
  const unit = resolvePosCartUnit(product.baseUnit, product.units, unitName);
  const basePrice = unit.alternateUnit?.priceOverride == null
    ? Number(product.retailPrice) * unit.unitMultiplier
    : Number(unit.alternateUnit.priceOverride);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-3 sm:p-4" onClick={onCancel}>
      <div ref={pickerDialogRef} role="dialog" aria-modal="true" className="max-h-[calc(100dvh-1.5rem)] w-full max-w-md overflow-auto rounded-card bg-surface shadow-e2 sm:max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-border sticky top-0 bg-surface">
          <h2 className="font-bold truncate">{productDisplayName(product)} · {unitName}</h2>
          <button onClick={onCancel} aria-label={t("common.close")} className="grid h-11 w-11 place-items-center rounded-xl text-slate-500 hover:bg-surface-2"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4">
          {groups.map((g) => (
            <div key={g.id}>
              <div className="text-[11px] font-bold uppercase text-slate-500 mb-1.5">{g.name}{g.required && <span className="text-er"> *</span>}{g.multi && <span className="text-slate-400 normal-case font-medium"> · {t("modifiers.multiSelect")}</span>}</div>
              <div className="flex flex-wrap gap-2">
                {g.options.map((o) => {
                  const on = (sel[g.id] ?? []).includes(o.id);
                  return (
                    <button key={o.id} onClick={() => pick(g, o.id)} aria-pressed={on} className={cn("min-h-11 min-w-11 rounded-full border px-3 py-1.5 text-sm transition", on ? "bg-primary-600 text-white border-primary-600" : "border-border hover:bg-surface-2")}>
                      {o.label}{o.priceDelta ? <span className={cn("font-mono ml-1", on ? "text-white/80" : "text-primary-600")}>+{formatCurrency(o.priceDelta)}</span> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div>
            <div className="text-[11px] font-bold uppercase text-slate-500 mb-1.5">{t("tables.lineNote")}</div>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("tables.lineNotePlaceholder")} className="min-h-11 w-full rounded-[10px] border border-border bg-canvas px-3 py-2 text-sm" />
          </div>
          {err && <p className="text-sm text-er">{err}</p>}
        </div>
        <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-border bg-surface px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-3">
          <span className="font-mono font-bold">{formatCurrency(basePrice + extra)}</span>
          <button onClick={confirm} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary-600 px-5 py-2 text-sm font-semibold text-white min-w-11"><Plus className="w-4 h-4" />{t("tables.addToOrder")}</button>
        </div>
      </div>
    </div>
  );
}

/** In phiếu bếp qua cửa sổ mới (tách biệt CSS app). */
function printTicket(tableName: string, items: TableCartItem[], t: ReturnType<typeof useTranslations>) {
  const w = window.open("", "_blank", "width=320,height=600");
  if (!w) return;
  const rows = items.map((i) => `
    <div style="margin:6px 0;border-bottom:1px dashed #999;padding-bottom:6px">
      <div style="display:flex;justify-content:space-between;font-weight:700;font-size:15px">
        <span>${escapeHtml(i.productName)}</span><span>x${i.quantity}</span>
      </div>
      ${i.modifiers.length ? `<div style="font-size:12px;color:#444">${i.modifiers.map((m) => escapeHtml(m.label)).join(", ")}</div>` : ""}
      ${i.note ? `<div style="font-size:12px;font-style:italic">“${escapeHtml(i.note)}”</div>` : ""}
    </div>`).join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${t("tables.kitchenTicket")}</title></head>
    <body style="font-family:monospace;padding:10px;width:280px">
      <div style="text-align:center;font-weight:800;font-size:17px">${t("tables.kitchenTicket")}</div>
      <div style="text-align:center;margin-bottom:8px">${escapeHtml(tableName)} · ${new Date().toLocaleTimeString()}</div>
      ${rows}
    </body></html>`);
  w.document.close(); w.focus(); w.print();
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}
