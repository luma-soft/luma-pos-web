"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  X,
} from "lucide-react";
import { FilterTriggerButton } from "@/components/list-search-filter";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  collectFocusableElements,
  LumaDateRangePicker,
  LumaEntityPicker,
  LumaWebPicker,
  type EntityPickerKind,
} from "../../sales/tabs/filter-drawer-shared";
import {
  DEFAULT_TIME_FILTER_PRESET,
  ORDER_TIME_PRESETS,
  isOrderDateRangeValid,
  resolveOrderTimePreset,
} from "@/lib/orders/filter-date-range";
import { Toggle } from "@/components/ui/toggle";
import { SHOW_WAREHOUSE } from "@/lib/inventory/warehouse-visibility";
import { useModalLayer } from "@/components/ui/use-modal-layer";

type Option = { value: string; label: string };
type Field =
  | "category"
  | "status"
  | "view"
  | "warehouse"
  | "supplier"
  | "product"
  | "stock"
  | "time"
  | "debt"
  | "reason"
  | "department"
  | "brand"
  | "kind"
  | "sort"
  | "price"
  | "priceBookId"
  | "priceCondition"
  | "priceAgainst";

type DraftField = Exclude<Field, "price">;
type FilterDraft = Record<DraftField | "from" | "to", string>;

type Props = {
  title: string;
  values: Record<string, string | undefined>;
  fields: Field[];
  resultCount?: number;
  resultLabel?: string;
  countEndpoint?: string;
  showPriceComparison?: boolean;
  defaultSort?: string;
  categories?: Option[];
  warehouses?: Option[];
  suppliers?: Option[];
  brands?: Option[];
  reasons?: Option[];
  departments?: Option[];
  queryValue?: string;
  localCount?: (draft: Record<string, string>, query: string) => number;
  useLocalOptions?: boolean;
};

const all = { value: "", label: "Tất cả" };
const productStatuses = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang kinh doanh" },
  { value: "inactive", label: "Ngừng kinh doanh" },
  { value: "draft", label: "Nháp" },
];
const purchaseStatuses = [
  all,
  { value: "received", label: "Đã nhập kho" },
  { value: "draft", label: "Chờ nhập kho" },
  { value: "returned", label: "Đã trả hàng" },
  { value: "cancelled", label: "Đã hủy" },
];
const stockOptions = [
  all,
  { value: "instock", label: "Còn hàng" },
  { value: "low", label: "Sắp hết" },
  { value: "out", label: "Hết hàng" },
];

export function InventoryFilterDrawer({
  title,
  values,
  fields,
  resultCount: initialResultCount,
  resultLabel = "sản phẩm",
  countEndpoint,
  showPriceComparison = false,
  defaultSort = "",
  categories = [],
  warehouses = [],
  suppliers = [],
  brands = [],
  reasons = [],
  departments = [],
  queryValue,
  localCount,
  useLocalOptions = false,
}: Props) {
  const router = useRouter();
  const t = useTranslations();
  const pathname = usePathname();
  const params = useSearchParams();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const isPurchaseFilter = title.includes("phiếu nhập");
  const isInternalUseFilter = fields.includes("reason");
  const defaultStatus = !isPurchaseFilter && !isInternalUseFilter && fields.includes("status") ? "active" : "";
  const internalUseStatuses = [
    all,
    { value: "draft", label: t("internalUse.status.draft") },
    { value: "approved", label: t("internalUse.status.approved") },
    { value: "pending", label: t("internalUse.status.pending") },
  ];

  const initial = useMemo<FilterDraft>(
    () => ({
      category: values.category ?? "",
      status: values.status || defaultStatus,
      view: values.view ?? "grouped",
      warehouse: fields.includes("warehouse") ? values.warehouseId ?? values.warehouse ?? "" : "",
      supplier: values.supplierId ?? "",
      product: fields.includes("product") ? values.productId ?? "" : "",
      stock: values.stock ?? "",
      time: values.timePreset ?? DEFAULT_TIME_FILTER_PRESET,
      from: values.from ?? "",
      to: values.to ?? "",
      debt: values.debtOnly ?? "",
      reason: values.reason ?? "",
      department: values.department ?? "",
      brand: values.brandId ?? "",
      kind: values.productKind ?? "",
      sort: values.sort ?? defaultSort,
      priceCondition: values.priceCondition ?? "",
      priceAgainst: values.priceAgainst ?? "",
      priceBookId: values.priceBookId ?? "",
    }),
    [defaultSort, defaultStatus, fields, values],
  );
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(initial);
  const [entityLabels, setEntityLabels] = useState<Record<string, string>>({});
  const [previewCount, setPreviewCount] = useState<number | null>(initialResultCount ?? null);
  const localPreviewCount = useMemo(
    () => open && localCount ? localCount(draft, queryValue ?? params.get("q") ?? "") : null,
    [draft, localCount, open, params, queryValue],
  );
  const resultCount = localCount ? localPreviewCount ?? initialResultCount : previewCount ?? initialResultCount;
  const activeCountEndpoint = localCount ? undefined : countEndpoint ??
    (title.includes("sản phẩm") || title.includes("thiết lập giá")
      ? "/api/inventory/products/count"
      : undefined);
  const range =
    draft.time === "custom"
      ? { from: draft.from, to: draft.to }
      : resolveOrderTimePreset(draft.time as never) ?? { from: "", to: "" };
  const customDateError =
    draft.time === "custom" && !isOrderDateRangeValid(draft.from, draft.to)
      ? "Khoảng ngày không hợp lệ hoặc vượt quá 1 năm."
      : "";
  const active = Object.entries(draft).filter(([key, value]) =>
    key !== "view" &&
    key !== "priceCondition" &&
    key !== "priceAgainst" &&
    key !== "priceBookId" &&
    key !== "from" &&
    key !== "to" &&
    Boolean(value) &&
    !(key === "status" && value === "all") &&
    // The default status (active products) is not a filter the user chose.
    !(key === "status" && value === defaultStatus) &&
    !(key === "time" && value === "all") &&
    !(key === "sort" && value === defaultSort),
  ).length + (showPriceComparison && draft.priceCondition && draft.priceAgainst ? 1 : 0);

  const close = useCallback(() => {
    setDraft(initial);
    setEntityLabels({});
    setOpen(false);
  }, [initial, setDraft, setEntityLabels, setOpen]);

  const layer = useModalLayer({ open, onEscape: close, elementRef: panelRef });

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const trigger = triggerRef.current;
    const focusElements = () => collectFocusableElements(panel);
    window.requestAnimationFrame(() => focusElements()[0]?.focus());
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Tab" || !layer.isTop()) return;
      const focusable = focusElements();
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const index = focusable.indexOf(document.activeElement as HTMLElement);
      const nextIndex = event.shiftKey
        ? index <= 0 ? focusable.length - 1 : index - 1
        : index === -1 || index === focusable.length - 1 ? 0 : index + 1;
      event.preventDefault();
      focusable[nextIndex]?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.requestAnimationFrame(() => trigger?.focus());
    };
  }, [close, layer, open]);

  useEffect(() => {
    if (!open || customDateError) return;
    if (!activeCountEndpoint) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const isPricingCount = activeCountEndpoint.includes("/pricing/count");
      const isProductCount = isPricingCount || activeCountEndpoint.includes("/products/count");
      const query = new URLSearchParams(
        isProductCount
          ? {
              q: queryValue ?? params.get("q") ?? "",
              categoryId: draft.category,
              brandId: draft.brand,
              supplierId: draft.supplier,
              productKind: draft.kind,
              status: draft.status || "active",
              stock: draft.stock,
              sort: draft.sort,
              view: draft.view,
              ...(showPriceComparison && draft.priceCondition && draft.priceAgainst
                ? {
                    priceCondition: draft.priceCondition,
                    priceAgainst: draft.priceAgainst,
                    priceBookId: draft.priceBookId,
                  }
                : {}),
            }
          : isInternalUseFilter
            ? {
              q: queryValue ?? params.get("q") ?? "",
              status: draft.status,
              warehouseId: draft.warehouse,
              reason: draft.reason,
              department: draft.department,
              from: range.from,
              to: range.to,
            }
            : {
              q: queryValue ?? params.get("q") ?? "",
              status: draft.status,
              supplierId: draft.supplier,
              productId: draft.product,
              warehouseId: draft.warehouse,
              from: range.from,
              to: range.to,
              debtOnly: draft.debt,
            },
      );
      try {
        const response = await fetch(`${activeCountEndpoint}?${query.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const payload = (await response.json()) as {
          ok?: boolean;
          data?: { total?: unknown };
        };
        if (!response.ok || !payload.ok || typeof payload.data?.total !== "number") {
          throw new Error("count_failed");
        }
        setPreviewCount(payload.data.total);
      } catch (error) {
        if ((error as Error).name !== "AbortError") setPreviewCount(null);
      }
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeCountEndpoint, customDateError, draft, isInternalUseFilter, localCount, open, params, queryValue, range.from, range.to, showPriceComparison]);

  function update(field: DraftField, value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
  }

  // The catalog is too long to send along: the picked name travels in the URL.
  const productOptions = values.productId
    ? [{ value: values.productId, label: values.productLabel ?? "" }]
    : [];

  function optionLabel(field: DraftField, options: Option[]) {
    const value = draft[field];
    return entityLabels[field] ?? options.find((option) => option.value === value)?.label ?? "";
  }

  function asyncPicker(
    field: "category" | "brand" | "supplier" | "warehouse" | "product",
    label: string,
    options: Option[],
    kind: EntityPickerKind,
    placeholder = `Tìm ${label.toLocaleLowerCase("vi")}`,
  ) {
    if (useLocalOptions && field !== "warehouse") return picker(field, label, options);
    return (
      <LumaEntityPicker
        label={label}
        name={field === "supplier" ? "supplierId" : field === "product" ? "productId" : field === "warehouse" ? "warehouseId" : field === "brand" ? "brandId" : "category"}
        labelName={`${field}Label`}
        kind={kind}
        endpoint="/api/inventory/filter-options"
        value={draft[field]}
        labelValue={optionLabel(field, options)}
        placeholder={placeholder}
        showLabel={isPurchaseFilter}
        onChange={(next) => {
          update(field, next.value);
          setEntityLabels((current) => ({ ...current, [field]: next.label }));
        }}
      />
    );
  }

  function picker(field: DraftField, label: string, options: Option[]) {
    return (
      <LumaWebPicker
        ariaLabel={label}
        name={field}
        value={draft[field]}
        options={options}
        searchable={options.length > 8}
        searchPlaceholder={`Tìm ${label.toLocaleLowerCase("vi")}`}
        onChange={(value) => update(field, value)}
      />
    );
  }

  function reset() {
    setDraft({
      category: "",
      status: defaultStatus,
      view: "grouped",
      warehouse: "",
      supplier: "",
      product: "",
      stock: "",
      time: DEFAULT_TIME_FILTER_PRESET,
      from: "",
      to: "",
      debt: "",
      reason: "",
      department: "",
      brand: "",
      kind: "",
      sort: defaultSort,
      priceCondition: "",
      priceAgainst: "",
      priceBookId: initial.priceBookId,
    });
    setEntityLabels({});
  }

  function apply() {
    const next = new URLSearchParams(params.toString());
    next.delete("page");
    if (queryValue != null) {
      if (queryValue.trim()) next.set("q", queryValue.trim());
      else next.delete("q");
    }
    for (const key of [
      "category",
      "status",
      "view",
      "warehouse",
      "warehouseId",
      "supplierId",
      "stock",
      "timePreset",
      "from",
      "to",
      "debtOnly",
      "reason",
      "department",
      "brandId",
      "productKind",
      "sort",
      "priceCondition",
      "priceAgainst",
    ]) next.delete(key);
    if (fields.includes("product")) {
      next.delete("productId");
      next.delete("productLabel");
      if (draft.product) {
        next.set("productId", draft.product);
        next.set("productLabel", optionLabel("product", productOptions));
      }
    }
    const map: Record<string, string> = {
      category: draft.category,
      status: draft.status,
      view: draft.view,
      [isPurchaseFilter ? "warehouseId" : "warehouse"]: draft.warehouse,
      supplierId: draft.supplier,
      stock: draft.stock,
      timePreset: draft.time,
      from: range.from,
      to: range.to,
      debtOnly: draft.debt,
      reason: draft.reason,
      department: draft.department,
      brandId: draft.brand,
      productKind: draft.kind,
      sort: draft.sort,
    };
    for (const [key, value] of Object.entries(map)) {
      if (
        value &&
        !(key === "view" && value === "grouped") &&
        !(key === "timePreset" && value === "all") &&
        !(key === "sort" && value === defaultSort)
      ) {
        next.set(key, value);
      }
    }
    if (showPriceComparison && draft.priceCondition && draft.priceAgainst) {
      next.set("priceCondition", draft.priceCondition);
      next.set("priceAgainst", draft.priceAgainst);
    }
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    setOpen(false);
  }

  const statusPicker = picker(
    "status",
    "Trạng thái phiếu",
    isPurchaseFilter
      ? purchaseStatuses
      : isInternalUseFilter
        ? internalUseStatuses
        : productStatuses,
  );

  return (
    <>
      <FilterTriggerButton
        ref={triggerRef}
        onClick={() => {
          setDraft(initial);
          setEntityLabels({});
          setOpen(true);
        }}
        label="Lọc"
        active={active > 0}
      />

      {/* The list's instant form must not apply a draft while it is being edited. */}
      {open && (
        <div className="fixed inset-0 z-50 bg-black/30" role="presentation" onMouseDown={close} onInput={(event) => event.stopPropagation()} onChange={(event) => event.stopPropagation()}>
          <aside
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="inventory-filter-title"
            className="ml-auto flex h-dvh w-full max-w-none flex-col bg-surface shadow-2xl lg:h-full lg:max-w-[460px]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header className="flex shrink-0 items-start justify-between border-b border-border px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top))] lg:px-6 lg:py-5">
              <div>
                <h2 id="inventory-filter-title" className="text-xl font-bold">{title}</h2>
                <p className="mt-1 text-sm text-slate-500">{active} điều kiện đang chọn</p>
              </div>
              <button type="button" aria-label="Đóng bộ lọc" onClick={close} className="rounded-lg p-2 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 min-h-11 lg:min-h-0 min-w-11 lg:min-w-0 min-h-11 lg:min-h-0 min-w-11 lg:min-w-0">
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-canvas px-3 py-3 pb-6 lg:space-y-6 lg:bg-surface lg:px-6 lg:py-5 [&>section]:rounded-2xl [&>section]:border [&>section]:border-border [&>section]:bg-surface [&>section]:p-3 lg:[&>section]:rounded-none lg:[&>section]:border-0 lg:[&>section]:bg-transparent lg:[&>section]:p-0">
              {isPurchaseFilter && (
                <section>
                  <h3 className="mb-3 font-bold">Tìm theo</h3>
                  <div className="space-y-3">
                    {fields.includes("supplier") && asyncPicker("supplier", "Nhà cung cấp", suppliers, "supplier")}
                    {fields.includes("product") && asyncPicker("product", "Có sản phẩm", productOptions, "product", "Tên, SKU hoặc mã vạch")}
                    {SHOW_WAREHOUSE && fields.includes("warehouse") && asyncPicker("warehouse", "Kho nhận", warehouses, "warehouse")}
                  </div>
                </section>
              )}

              {!isPurchaseFilter && fields.includes("kind") && <section><h3 className="mb-3 font-bold">Loại hàng</h3>{picker("kind", "Loại hàng", [all, { value: "product", label: "Sản phẩm" }, { value: "service", label: "Dịch vụ" }, { value: "combo", label: "Combo" }])}</section>}
              {!isPurchaseFilter && !isInternalUseFilter && fields.includes("status") && <section><h3 className="mb-3 font-bold">Trạng thái kinh doanh</h3>{statusPicker}</section>}
              {fields.includes("sort") && <section><h3 className="mb-3 font-bold">Sắp xếp</h3>{picker("sort", "Sắp xếp", [
                all,
                { value: "recent_sales", label: t("settings.ui.productBrowse.sort.recent_sales") },
                { value: "updated", label: t("settings.ui.productBrowse.sort.updated") },
                { value: "name", label: t("settings.ui.productBrowse.sort.name") },
                { value: "sku", label: t("settings.ui.productBrowse.sort.sku") },
                ...(showPriceComparison ? [{ value: "cost", label: t("settings.ui.productBrowse.sort.cost") }] : []),
                { value: "retail", label: t("settings.ui.productBrowse.sort.retail") },
                { value: "stock", label: t("settings.ui.productBrowse.sort.stock") },
              ])}</section>}
              {fields.includes("view") && <section><h3 className="mb-3 font-bold">Hiển thị</h3>{picker("view", "Hiển thị", [{ value: "grouped", label: "Nhóm sản phẩm" }, { value: "flat", label: "Danh sách phẳng" }])}</section>}
              {fields.includes("stock") && <section><h3 className="mb-3 font-bold">Tình trạng tồn</h3>{picker("stock", "Tình trạng tồn", stockOptions)}</section>}
              {showPriceComparison && fields.includes("price") && (
                <section>
                  <h3 className="mb-3 font-bold">{t("inventory.priceFilter.title")}</h3>
                  <div className="space-y-3">
                    {picker("priceCondition", t("inventory.priceFilter.condition"), [
                      { value: "", label: t("inventory.priceFilter.chooseCondition") },
                      { value: "lt", label: t("inventory.priceFilter.lt") },
                      { value: "lte", label: t("inventory.priceFilter.lte") },
                      { value: "eq", label: t("inventory.priceFilter.eq") },
                      { value: "gte", label: t("inventory.priceFilter.gte") },
                      { value: "gt", label: t("inventory.priceFilter.gt") },
                    ])}
                    {picker("priceAgainst", t("inventory.priceFilter.against"), [
                      { value: "", label: t("inventory.priceFilter.chooseAgainst") },
                      { value: "cost", label: t("inventory.priceFilter.cost") },
                      { value: "lastPurchase", label: t("inventory.priceFilter.lastPurchase") },
                    ])}
                  </div>
                </section>
              )}
              {!isPurchaseFilter && fields.includes("category") && <section><h3 className="mb-3 font-bold">Danh mục</h3>{asyncPicker("category", "Danh mục", categories, "category")}</section>}
              {!isPurchaseFilter && fields.includes("brand") && <section><h3 className="mb-3 font-bold">Thương hiệu</h3>{asyncPicker("brand", "Thương hiệu", brands, "brand")}</section>}
              {!isPurchaseFilter && fields.includes("supplier") && <section><h3 className="mb-3 font-bold">Nhà cung cấp</h3>{asyncPicker("supplier", "Nhà cung cấp", suppliers, "supplier")}</section>}
              {SHOW_WAREHOUSE && !isPurchaseFilter && fields.includes("warehouse") && <section><h3 className="mb-3 font-bold">Kho</h3>{asyncPicker("warehouse", "Kho", warehouses, "warehouse")}</section>}
              {fields.includes("reason") && <section><h3 className="mb-3 font-bold">Loại xuất</h3>{picker("reason", "Loại xuất", [all, ...reasons])}</section>}
              {fields.includes("department") && <section><h3 className="mb-3 font-bold">Người nhận / bộ phận</h3>{picker("department", "Người nhận / bộ phận", [all, ...departments])}</section>}

              {fields.includes("time") && (
                <section>
                  <h3 className="mb-3 font-bold">Thời gian</h3>
                  {picker("time", "Khoảng thời gian", ORDER_TIME_PRESETS.map((option) => ({ value: option.value, label: option.label })))}
                  {draft.time === "custom" ? (
                    <div className="mt-3">
                      <LumaDateRangePicker
                        fromName="from"
                        toName="to"
                        from={draft.from}
                        to={draft.to}
                        error={customDateError}
                        onChange={(from, to) => setDraft((current) => ({ ...current, from, to }))}
                      />
                    </div>
                  ) : range.from ? (
                    <p className="mt-3 flex items-center gap-2 text-sm text-slate-500"><CalendarDays className="size-4 text-primary-600" />{range.from} – {range.to}</p>
                  ) : null}
                </section>
              )}

              {(isPurchaseFilter || isInternalUseFilter) && fields.includes("status") && <section><h3 className="mb-3 font-bold">Trạng thái phiếu</h3>{statusPicker}</section>}
              {fields.includes("debt") && (
                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <span><span className="block font-semibold">Chỉ phiếu còn nợ</span><span className="text-xs text-slate-500">Bật để xem các phiếu nhập còn nợ</span></span>
                  <Toggle aria-label="Chỉ phiếu còn nợ" checked={draft.debt === "1"} onChange={(checked) => update("debt", checked ? "1" : "")} />
                </div>
              )}
            </div>

            <footer className="flex shrink-0 gap-2 border-t border-border bg-surface px-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] pt-3 lg:gap-3 lg:px-6 lg:py-4">
              <button type="button" onClick={reset} className="min-h-14 min-w-11 shrink-0 rounded-[18px] border border-primary-600 px-4 text-sm font-bold text-primary-700 lg:min-h-11 lg:flex-1 lg:rounded-lg lg:px-0">Xóa lọc</button>
              <button type="button" disabled={Boolean(customDateError)} onClick={apply} className="min-h-14 min-w-0 flex-1 rounded-[18px] bg-primary-600 px-2 text-center text-sm font-bold text-white disabled:opacity-50 lg:min-h-11 lg:min-w-11 lg:rounded-lg">
                Xem {resultCount == null ? "danh sách" : `${resultCount.toLocaleString("vi-VN")} ${resultLabel}`}
              </button>
            </footer>
          </aside>
        </div>
      )}
    </>
  );
}
