"use client";

import { settleAction } from "@/lib/settle-action";
import { DETAIL_TAB_PARAM, useUrlTab } from "@/lib/use-url-tab";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileBottomSearchBar } from "@/components/mobile-bottom-bar";
import { MobilePushedScreen } from "@/components/mobile-pushed-screen";
import { nativeCurrency, CustomerMobileRow, MobileCustomerDetail, MobileCustomerFilterScreen, WalkInMobileRow } from "./customer-mobile";
import { MobileListTotalsCard } from "@/components/partners/mobile-list-totals-card";
import { DesktopPagination, useMobileLoadMore, type LoadMoreSource } from "@/components/mobile-load-more";
import { MoneyInput } from "@/components/ui/money-input";
import { DateInput } from "@/components/ui/date-input";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import { OrderDetailLink } from "@/components/order-detail-link";
import { Checkbox } from "@/components/ui/checkbox";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  Ban,
  CalendarDays,
  Pencil,
  Plus,
  Trash2,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import { Pagination } from "@/components/pagination";
import {
  DataTableShell,
  RowPreviewModal,
  stopRowToggle,
  type DataTableColumn,
} from "@/components/data-table";
import { InstantFilterForm } from "@/components/instant-filter-form";
import {
  FilterTriggerButton,
  ListSearchFilterBar,
  ListSearchInput,
} from "@/components/list-search-filter";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { CustomerCreateDialog } from "@/components/partners/customer-create-dialog";
import { buttonVariants } from "@/components/ui/button-variants";
import { Routes } from "@/lib/routes";
import { updateModalUrlQuery } from "@/lib/modal-url-query";
import { useModalSearchParams } from "@/lib/use-modal-search-params";
import { detailReturnAction, RETURN_TO_PARAM } from "@/lib/detail-return";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { setCustomerActive } from "@/lib/actions/partners";
import type { CustomerFilters, CustomerListResult } from "@/lib/data/partners";
import { CustomerEdit } from "../../customers/[id]/customer-edit";
import { OrderStatusBadge, PaymentStatusBadge } from "../../orders/status-badges";
import type { PrintTemplate } from "@/lib/print/template-shared";
import { PrintTemplateMenu } from "@/components/print/print-template-menu";
import { CustomerReceivableActions } from "@/components/partners/customer-receivable-actions";
import { CustomerGrossProfit } from "@/components/customer-gross-profit";
import { CancelFinancialVoucherButton } from "@/components/partners/cancel-financial-voucher-button";
import {
  DEFAULT_PARTNER_DEBT_FILTER,
  PartnerDebtFilterControl,
  matchesPartnerDebtFilter,
} from "@/components/partners/partner-debt-filter";
import { useModalLayer } from "@/components/ui/use-modal-layer";

type CustomerRow = CustomerListResult["rows"][number];
const WALK_IN_ROW_ID = "__walk_in_customer_summary__";
type CustomerExpandTab = "info" | "sales" | "debt";
const CUSTOMER_EXPAND_TABS: CustomerExpandTab[] = ["info", "sales", "debt"];
const CUSTOMER_TYPES = ["retail", "wholesale", "contractor", "agent"] as const;
const FILTER_KEYS: Array<keyof CustomerFilters> = [
  "type",
  "createdFrom",
  "createdTo",
  "lastTxFrom",
  "lastTxTo",
  "totalFrom",
  "totalTo",
  "debtFrom",
  "debtTo",
];

export function CustomersTable({
  data,
  filters,
  returnPrintTemplates,
  aiPreview = false,
  initialDetailCustomer = null,
  loadMore,
}: {
  /** Phones: append further pages automatically (desktop keeps pagination). */
  loadMore?: LoadMoreSource<CustomerRow>;
  data: CustomerListResult;
  filters: CustomerFilters;
  returnPrintTemplates: Pick<PrintTemplate, "id" | "name" | "paperDefault">[];
  aiPreview?: boolean;
  initialDetailId?: string | null;
  initialDetailCustomer?: CustomerRow | null;
}) {
  const t = useTranslations();
  const phone = usePhoneLayout();
  const [filterOpen, setFilterOpen] = useState(false);
  const filterDialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({ open: filterOpen && !phone, onEscape: () => setFilterOpen(false), elementRef: filterDialogRef });
  return (
    <div className="min-w-0">
      <section className="min-w-0">
        <CustomerRows
          data={data}
          filters={filters}
          returnPrintTemplates={returnPrintTemplates}
          aiPreview={aiPreview}
          initialDetailCustomer={initialDetailCustomer}
          onOpenFilters={() => setFilterOpen(true)}
          loadMore={loadMore}
        />

        <DesktopPagination>
          <Pagination
            page={data.page}
            pageCount={data.pageCount}
            total={data.total}
            pageSize={data.pageSize}
            unitLabel={t("customers.unitLabel")}
          />
        </DesktopPagination>
      </section>

      {filterOpen && phone && (
        <MobileCustomerFilterScreen filters={filters} pageSize={data.pageSize} onClose={() => setFilterOpen(false)} />
      )}
      {filterOpen && !phone && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/40"
          role="presentation"
          onMouseDown={() => setFilterOpen(false)}
        >
          <div ref={filterDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="customers-filter-title"
            className="ml-auto flex h-[100dvh] w-full max-w-none flex-col overflow-auto bg-surface p-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl lg:h-full lg:max-w-md lg:py-4"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 id="customers-filter-title" className="text-base font-bold">
                {t("customers.filters.title")}
              </h2>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-surface-2 hover:text-slate-700 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <CustomerFilterForm filters={filters} pageSize={data.pageSize} />
          </div>
        </div>
      )}
    </div>
  );
}

function CustomerSearch({
  filters,
  pageSize,
  onOpenFilters,
  onCreate,
}: {
  filters: CustomerFilters;
  pageSize: number;
  onOpenFilters: () => void;
  onCreate?: () => void;
}) {
  const t = useTranslations();

  return (
    <ListSearchFilterBar
      search={
        <InstantFilterForm action={Routes.Partners}>
          <input type="hidden" name="tab" value="customers" />
          <input type="hidden" name="size" value={pageSize} />
          <HiddenFilterInputs filters={filters} includeQ={false} />
          <ListSearchInput
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder={t("customers.searchPlaceholder")}
          />
        </InstantFilterForm>
      }
      mobileAction={onCreate ? { label: t("mobile.customers.add"), onClick: onCreate } : undefined}
      filter={
        <FilterTriggerButton
          onClick={onOpenFilters}
          label={t("suppliers.filter.button")}
          active={Boolean(filters.owing) || FILTER_KEYS.some((key) => Boolean(filters[key]))}
          hideLabelOnSmallScreens
        />
      }
    />
  );
}

function CustomerRows({
  data,
  filters,
  returnPrintTemplates,
  aiPreview,
  onOpenFilters,
  initialDetailCustomer,
  loadMore,
}: {
  loadMore?: LoadMoreSource<CustomerRow>;
  data: CustomerListResult;
  filters: CustomerFilters;
  returnPrintTemplates: Pick<PrintTemplate, "id" | "name" | "paperDefault">[];
  aiPreview: boolean;
  onOpenFilters: () => void;
  initialDetailCustomer: CustomerRow | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useModalSearchParams();
  const { rows: loadedRows, footer: loadMoreFooter } = useMobileLoadMore(data.rows, loadMore, (row) => row.id);
  const phone = usePhoneLayout();
  // NativeCustomerFilterSelection.activeCount: date and amount ranges count once each.
  const activeFilterCount = [
    Boolean(filters.type),
    Boolean(filters.owing),
    Boolean(filters.createdFrom || filters.createdTo),
    Boolean(filters.lastTxFrom || filters.lastTxTo),
    Boolean(filters.totalFrom || filters.totalTo),
    Boolean(filters.debtFrom || filters.debtTo),
  ].filter(Boolean).length;
  const [createOpen, setCreateOpen] = useState(aiPreview);
  const [walkInSelected, setWalkInSelected] = useState(false);
  const selectedCustomerId = searchParams.get("detailCustomerId")
    ?? (walkInSelected ? WALK_IN_ROW_ID : null);
  const [detailTab, setDetailTab] = useUrlTab<CustomerExpandTab>(DETAIL_TAB_PARAM, CUSTOMER_EXPAND_TABS, "info");
  const selectedCustomer =
    loadedRows.find((customer) => customer.id === selectedCustomerId) ??
    (initialDetailCustomer?.id === selectedCustomerId
      ? initialDetailCustomer
      : null);
  const isWalkInSelected = selectedCustomerId === WALK_IN_ROW_ID;
  const walkInRow = data.walkInSummary?.orderCount
    ? ({
        id: WALK_IN_ROW_ID,
        name: t("orders.walkIn"),
        code: null,
        phone: null,
        currentDebt: "0",
        grossSales: String(data.walkInSummary.grossSales),
        totalSpent: String(data.walkInSummary.netSales),
      } as unknown as CustomerRow)
    : null;
  const tableRows = walkInRow ? [walkInRow, ...loadedRows] : loadedRows;
  function closeCustomer() {
    setWalkInSelected(false);
    const back = detailReturnAction(searchParams.get(RETURN_TO_PARAM));
    if (back.kind === "back") router.back();
    else if (back.kind === "replace") router.replace(back.href, { scroll: false });
    else updateModalUrlQuery({ detailCustomerId: null, [DETAIL_TAB_PARAM]: null });
  }
  function openCustomer(customer: CustomerRow) {
    if (customer.id === WALK_IN_ROW_ID) {
      setWalkInSelected(true);
      return;
    }
    setWalkInSelected(false);
    updateModalUrlQuery({
      tab: "customers",
      [DETAIL_TAB_PARAM]: null,
      detailCustomerId: customer.id,
      detailSupplierId: null,
    }, "push");
  }
  const columns: DataTableColumn<CustomerRow>[] = [
    {
      key: "select",
      label: (
        <Checkbox className="h-4 w-4" aria-label={t("customers.selectAll")} />
      ),
      required: true,
      width: "44px",
      align: "center",
      render: (customer) => (
        customer.id === WALK_IN_ROW_ID ? null : (
          <Checkbox
            className="h-4 w-4"
            aria-label={customer.name}
            onClick={stopRowToggle}
          />
        )
      ),
    },
    {
      key: "name",
      label: t("customers.cols.name"),
      required: true,
      width: "300px",
      wrap: true,
      render: (customer) => customer.id === WALK_IN_ROW_ID ? (
        <div>
          <div className="font-semibold">{t("orders.walkIn")}</div>
          <div className="mt-1 text-xs font-normal text-slate-500">
            {new Intl.NumberFormat(locale).format(data.walkInSummary?.orderCount ?? 0)} {t("customers.walkInCount")}
          </div>
        </div>
      ) : (
        <PartnerDetailLink
          kind="customer"
          partnerId={customer.id}
          name={customer.name}
          openInCurrentTab
          className="block w-full whitespace-normal break-words font-semibold"
        />
      ),
    },
    {
      key: "code",
      label: t("customers.cols.code"),
      defaultVisible: true,
      width: "130px",
      render: (customer) => customer.id === WALK_IN_ROW_ID ? "—" : (
        <span className="font-medium">{customer.code ?? "—"}</span>
      ),
    },
    {
      key: "phone",
      label: t("customers.cols.phone"),
      defaultVisible: true,
      width: "130px",
      render: (customer) => customer.id === WALK_IN_ROW_ID ? "—" : (
        <span className="text-slate-600 dark:text-slate-300">
          {customer.phone ?? "—"}
        </span>
      ),
    },
    {
      key: "debt",
      label: t("customers.cols.debtCurrent"),
      defaultVisible: true,
      align: "right",
      width: "150px",
      cellClassName: (customer) =>
        Number(customer.currentDebt) > 0
          ? "font-semibold text-er"
          : "font-semibold text-slate-400",
      render: (customer) => formatCurrency(Number(customer.currentDebt)),
    },
    {
      key: "grossSales",
      label: t("customers.cols.totalGrossSales"),
      defaultVisible: true,
      align: "right",
      width: "170px",
      cellClassName: "font-semibold text-primary-600",
      render: (customer) => formatCurrency(Number(customer.grossSales)),
    },
    {
      key: "netSales",
      label: t("customers.cols.totalSalesNet"),
      defaultVisible: true,
      align: "right",
      width: "290px",
      render: (customer) => formatCurrency(Number(customer.totalSpent)),
    },
  ];

  return (
    <>
      {/* Phones: LumaListTotalsCard and the active-filter row above the plain list. */}
      {activeFilterCount > 0 && (
        <div className="flex items-center gap-2 px-1 py-2 lg:hidden">
          <span className="min-w-0 flex-1 text-[12px] font-medium text-ios-accent">{t("mobile.customers.filtersActive", { count: activeFilterCount })}</span>
          <Link href={`${Routes.Partners}?tab=customers`} className="text-[12px] font-semibold text-ios-accent">{t("mobile.customers.clearFilters")}</Link>
        </div>
      )}
      <MobileListTotalsCard
        metrics={[
          { id: "debt", title: t("mobile.customers.totalDebt"), value: nativeCurrency(data.totalDebt), tone: data.totalDebt > 0 ? "text-ios-red" : "text-ios-label-secondary" },
          { id: "gross", title: t("mobile.customers.totalGrossSales"), value: nativeCurrency(data.totalGrossSales), tone: "text-ios-accent" },
          { id: "net", title: t("mobile.customers.totalNetSales"), value: nativeCurrency(data.totalNetSales) },
        ]}
      />
      <DataTableShell
        tableId="partners.customers"
        rows={tableRows}
        columns={columns}
        getRowId={(customer) => customer.id}
        onRowClick={openCustomer}
        rowClickMode="row"
        minWidth="980px"
        empty={
          <div className="rounded-card border border-dashed border-border bg-surface p-12 text-center text-slate-400">
            <User className="mx-auto mb-3 h-10 w-10 opacity-60" />
            <p className="font-medium">{t("customers.empty")}</p>
          </div>
        }
        summaryCells={[
          { key: "debt", content: <span className="font-semibold text-er">{formatCurrency(data.totalDebt)}</span> },
          { key: "grossSales", content: <span className="font-semibold text-primary-600">{formatCurrency(data.totalGrossSales)}</span> },
          { key: "netSales", content: formatCurrency(data.totalNetSales) },
        ]}
        toolbar={
          <div className="flex w-full flex-col gap-3 max-lg:hidden lg:flex-row lg:items-center lg:justify-between">
            <CustomerSearch
              filters={filters}
              pageSize={data.pageSize}
              onOpenFilters={onOpenFilters}
            />
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className={cn(
                  buttonVariants({ variant: "default", size: "default" }),
                  "shrink-0",
                )}
              >
                <Plus className="h-4 w-4" />
                {t("customers.createNew")}
              </button>
            </div>
          </div>
        }
        mobileListClassName="max-lg:-mx-ios-inset max-lg:space-y-0 max-lg:bg-surface"
        mobileRowClassName="max-lg:rounded-none max-lg:border-0 max-lg:bg-[linear-gradient(var(--color-border),var(--color-border))] max-lg:bg-[length:calc(100%-70px)_1px] max-lg:bg-right-bottom max-lg:bg-no-repeat"
        renderMobileRow={({ row: customer }) => customer.id === WALK_IN_ROW_ID ? (
          <WalkInMobileRow
            orderCount={data.walkInSummary?.orderCount ?? 0}
            netSales={Number(data.walkInSummary?.netSales ?? 0)}
            onOpen={() => openCustomer(customer)}
          />
        ) : (
          <CustomerMobileRow customer={customer} onOpen={() => openCustomer(customer)} />
        )}
      />
      {loadMoreFooter}
      <MobileBottomSearchBar>
        <CustomerSearch
          filters={filters}
          pageSize={data.pageSize}
          onOpenFilters={onOpenFilters}
          onCreate={() => setCreateOpen(true)}
        />
      </MobileBottomSearchBar>
      {phone && isWalkInSelected && data.walkInSummary && (
        <MobilePushedScreen title={t("mobile.customers.walkInDetail")} onBack={closeCustomer}>
          <div className="px-ios-inset pt-2">
            <WalkInCustomerDetail summary={data.walkInSummary} />
          </div>
        </MobilePushedScreen>
      )}
      {phone && selectedCustomer && (
        <MobileCustomerDetail
          customer={selectedCustomer}
          onBack={closeCustomer}
        />
      )}
      <CustomerCreateDialog
        open={createOpen}
        aiPreview={aiPreview}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          setCreateOpen(false);
          router.refresh();
        }}
      />
      <RowPreviewModal
        open={Boolean(selectedCustomerId) && !phone}
        onClose={closeCustomer}
        title={isWalkInSelected ? t("orders.walkIn") : selectedCustomer?.name ?? t("customers.expand.profile")}
        subtitle={
          selectedCustomer
            ? [selectedCustomer.code, selectedCustomer.phone]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        closeLabel={t("common.close")}
        bodyClassName="flex flex-col !overflow-hidden"
        footer={
          selectedCustomer && (
            <CustomerDetailFooter customer={selectedCustomer} tab={detailTab} />
          )
        }
      >
        {isWalkInSelected && data.walkInSummary ? (
          <WalkInCustomerDetail summary={data.walkInSummary} />
        ) : selectedCustomer ? (
          <CustomerDetail
            customer={selectedCustomer}
            tab={detailTab}
            returnPrintTemplates={returnPrintTemplates}
            onTabChange={setDetailTab}
          />
        ) : (
          <div className="p-8 text-center text-sm text-slate-500">
            {t("errors.notFound")}
          </div>
        )}
      </RowPreviewModal>
    </>
  );
}

type WalkInOrderRow = {
  id: string;
  code: string;
  status: string;
  paymentStatus: string;
  total: number | string;
  createdAt: string;
  productNames: string;
  itemCount: number;
};

type WalkInOrderPage = {
  rows: WalkInOrderRow[];
  total: number;
  page: number;
  pageCount: number;
};

async function fetchWalkInOrders(page: number): Promise<WalkInOrderPage> {
  const response = await fetch(
    `/api/partners/customers/walk-in/orders?page=${page}&pageSize=20`,
    { headers: { Accept: "application/json" } },
  );
  const payload = (await response.json()) as {
    ok?: boolean;
    error?: string;
    data?: WalkInOrderPage;
  };
  if (!response.ok || !payload.ok || !payload.data) {
    throw new Error(payload.error ?? "errors.notFound");
  }
  return payload.data;
}

function WalkInCustomerDetail({
  summary,
}: {
  summary: NonNullable<CustomerListResult["walkInSummary"]>;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreTriggerRef = useRef<HTMLDivElement>(null);
  const loadingMoreRef = useRef(false);
  const [orders, setOrders] = useState<WalkInOrderRow[]>([]);
  const [page, setPage] = useState(0);
  const [pageCount, setPageCount] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = useCallback(async (nextPage: number, append: boolean) => {
    if (append) {
      if (loadingMoreRef.current) return;
      loadingMoreRef.current = true;
      setIsLoadingMore(true);
    }
    else setIsLoading(true);
    setError(null);
    try {
      const result = await fetchWalkInOrders(nextPage);
      setOrders((current) => append ? [...current, ...result.rows] : result.rows);
      setPage(result.page);
      setPageCount(result.pageCount);
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "errors.notFound";
      setError(t.has(message) ? t(message as never) : t("errors.notFound"));
    } finally {
      loadingMoreRef.current = false;
      setIsLoading(false);
      setIsLoadingMore(false);
    }
  }, [t]);

  useEffect(() => {
    void Promise.resolve().then(() => loadPage(1, false));
  }, [loadPage]);

  useEffect(() => {
    const root = scrollContainerRef.current;
    const target = loadMoreTriggerRef.current;
    if (!root || !target || page >= pageCount || isLoading || isLoadingMore || error) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void loadPage(page + 1, true);
      },
      { root, rootMargin: "240px 0px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [error, isLoading, isLoadingMore, loadPage, orders.length, page, pageCount]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Metric
          label={t("customers.walkInCount")}
          value={new Intl.NumberFormat(locale).format(summary.orderCount)}
          tone="muted"
        />
        <Metric
          label={t("customers.cols.totalGrossSales")}
          value={formatCurrency(Number(summary.grossSales))}
          tone="blue"
        />
        <Metric
          label={t("customers.cols.totalSalesNet")}
          value={formatCurrency(Number(summary.netSales))}
        />
      </div>

      <CustomerGrossProfit walkIn />

      <section ref={scrollContainerRef} className="min-h-0 flex-1 overflow-auto">
        <h3 className="sticky top-0 z-10 mb-2 bg-surface py-1 text-sm font-bold">{t("customers.history.title")}</h3>
        <div className="divide-y divide-border-soft rounded-card border border-border-soft">
          {orders.map((order) => (
            <article key={order.id} className="space-y-2 p-3">
              <div className="flex items-start justify-between gap-3">
                <OrderDetailLink
                  orderId={order.id}
                  className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                >
                  {order.code}
                </OrderDetailLink>
                <OrderStatusBadge status={order.status} />
              </div>
              <div className="text-xs text-slate-500">{formatDate(order.createdAt)}</div>
              <div className="text-sm text-slate-600 dark:text-slate-300">
                {order.productNames || t("customers.emptyValue")}
              </div>
              <div className="text-right text-sm font-semibold tabular-nums">
                {formatCurrency(Number(order.total))}
              </div>
            </article>
          ))}

          {isLoading && orders.length === 0 && (
            <div className="space-y-3 p-4" aria-label={t("common.loading")}>
              {[0, 1, 2].map((item) => (
                <div key={item} className="h-16 animate-pulse rounded-lg bg-surface-2" />
              ))}
            </div>
          )}

          {!isLoading && error && orders.length === 0 && (
            <div className="p-4 text-sm text-er" role="alert">{error}</div>
          )}

          {!isLoading && !error && orders.length === 0 && (
            <div className="p-4 text-sm text-slate-500">{t("customers.expand.emptySales")}</div>
          )}
        </div>
        {error && orders.length === 0 ? (
          <button
            type="button"
            onClick={() => void loadPage(1, false)}
            className="mt-3 min-h-11 rounded-lg px-3 text-sm font-semibold text-primary-600 hover:bg-surface-2"
          >
            {t("common.retry")}
          </button>
        ) : error ? (
          <button
            type="button"
            onClick={() => void loadPage(page + 1, true)}
            disabled={isLoadingMore}
            className="mt-3 min-h-11 w-full rounded-lg px-3 text-sm font-semibold text-primary-600 hover:bg-surface-2 disabled:opacity-60"
          >
            {t("common.retry")}
          </button>
        ) : isLoadingMore ? (
          <div className="mt-3 space-y-2" aria-label={t("common.loading")}>
            <div className="h-16 animate-pulse rounded-lg bg-surface-2" />
          </div>
        ) : page < pageCount ? (
          <div ref={loadMoreTriggerRef} className="h-px" aria-hidden="true" />
        ) : null}
      </section>
    </div>
  );
}

function CustomerDetail({
  customer,
  tab,
  returnPrintTemplates,
  onTabChange,
}: {
  customer: CustomerRow;
  tab: CustomerExpandTab;
  returnPrintTemplates: Pick<PrintTemplate, "id" | "name" | "paperDefault">[];
  onTabChange: (tab: CustomerExpandTab) => void;
}) {
  const t = useTranslations();

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface">
      <div className="flex shrink-0 items-center gap-6 overflow-x-auto overscroll-x-contain border-b border-border-soft text-sm font-semibold text-slate-500 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {CUSTOMER_EXPAND_TABS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => onTabChange(key)}
            className={cn(
              "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border-b-2 px-2 transition-colors lg:min-h-0 lg:min-w-0 lg:pb-2",
              tab === key
                ? "border-primary-600 text-primary-600"
                : "border-transparent hover:text-slate-800 dark:hover:text-slate-200",
            )}
          >
            {t(`customers.expand.tabs.${key}`)}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden pt-4">
        {tab === "info" && <CustomerInfoPanel customer={customer} />}
        {tab === "sales" && (
          <CustomerSalesPanel
            customer={customer}
            returnPrintTemplates={returnPrintTemplates}
          />
        )}
        {tab === "debt" && <CustomerDebtPanel customer={customer} />}
      </div>
    </div>
  );
}

function CustomerInfoPanel({ customer }: { customer: CustomerRow }) {
  const t = useTranslations();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-auto pr-1">
        <div className="grid gap-5 lg:grid-cols-[150px_minmax(0,1fr)]">
          <div className="grid h-36 w-36 place-items-center rounded-full bg-primary-50 text-primary-300 dark:bg-primary-950/30">
            <User className="h-20 w-20" />
          </div>

          <div className="min-w-0">
            <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <h3 className="truncate text-lg font-bold text-slate-900 dark:text-slate-100">
                  {customer.name}{" "}
                  <span className="text-sm font-medium text-slate-500">
                    {customer.code}
                  </span>
                </h3>
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
                  <span>
                    {t("customers.expand.createdBy")}:{" "}
                    <b>{customer.createdByName ?? t("customers.emptyValue")}</b>
                  </span>
                  <span className="hidden h-4 w-px bg-border-soft sm:inline-block" />
                  <span>
                    {t("customers.expand.createdAt")}:{" "}
                    <b>{formatDate(customer.createdAt)}</b>
                  </span>
                  <span className="hidden h-4 w-px bg-border-soft sm:inline-block" />
                  <span>
                    {t("customers.expand.group")}:{" "}
                    <b>
                      {customer.customerGroupName ??
                        t(`customers.types.${customer.type}`)}
                    </b>
                  </span>
                </div>
              </div>
              <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {t("customers.expand.profile")}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-3">
              <InfoField
                label={t("customers.cols.phone")}
                value={customer.phone}
              />
              <InfoField
                label={t("customers.expand.birthday")}
                value={customer.birthday ? formatDate(customer.birthday) : null}
              />
              <InfoField
                label={t("customers.expand.gender")}
                value={customer.gender}
              />
              <InfoField label="Email" value={customer.email} />
              <InfoField label="Facebook" value={customer.facebook} />
              <InfoField
                label={t("customers.fields.address")}
                value={customer.address}
              />
            </div>
          </div>
        </div>

        <CustomerGrossProfit customerId={customer.id} />

        <div className="border-t border-border-soft pt-4">
          <h4 className="mb-3 text-sm font-bold text-primary-600">
            {t("customers.expand.invoiceInfo")}
          </h4>
          <div className="grid grid-cols-1 gap-x-8 gap-y-4 md:grid-cols-2">
            <InfoField
              label={t("customers.fields.taxCode")}
              value={customer.taxCode}
            />
            <InfoField
              label={t("customers.fields.note")}
              value={customer.note}
              icon={Pencil}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function useSalesPaymentMethodLabel() {
  const t = useTranslations();
  return (row: CustomerRow["salesHistory"][number]) => {
    const method = row.paymentMethod;
    if (!method) return null;
    const key = row.kind === "return" ? `returns.refundMethods.${method}` : `pos.payMethods.${method}`;
    return t.has(key) ? t(key) : method;
  };
}

function salesPaymentAmounts(row: CustomerRow["salesHistory"][number]) {
  const total = Number(row.total);
  const paid = Number(row.amountPaid);
  const remaining = row.kind === "order" && row.status !== "cancelled" ? (row.amountDue ?? Math.max(total - paid, 0)) : 0;
  return { total, paid, remaining };
}

function CustomerSalesPanel({
  customer,
  returnPrintTemplates,
}: {
  customer: CustomerRow;
  returnPrintTemplates: Pick<PrintTemplate, "id" | "name" | "paperDefault">[];
}) {
  const t = useTranslations();
  const methodLabel = useSalesPaymentMethodLabel();

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {customer.salesHistory.length === 0 ? (
        <div className="min-h-0 flex-1 overflow-auto">
          <EmptyPanel message={t("customers.expand.emptySales")} />
        </div>
      ) : (
        <>
          <div
            className="min-h-0 flex-1 divide-y divide-border-soft overflow-auto lg:hidden"
            data-mobile-audit="customer-sales"
          >
            {customer.salesHistory.map((row) => (
              <article
                key={`${row.kind}-${row.id}`}
                className="space-y-2 border border-border-soft p-3 first:rounded-t-card last:rounded-b-card"
              >
                <div className="flex items-start justify-between gap-3">
                  {row.kind === "order" && row.orderId ? (
                    <OrderDetailLink
                      orderId={row.orderId}
                      className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    >
                      {row.code}
                    </OrderDetailLink>
                  ) : (
                    <PrintTemplateMenu
                      baseHref={`/returns/${row.id}/print`}
                      templates={returnPrintTemplates}
                      label={row.code}
                      className="min-h-11 min-w-11 font-semibold text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    />
                  )}
                  <OrderStatusBadge status={row.status} />
                </div>
                <div className="text-xs text-slate-500">
                  {formatDate(row.createdAt)} ·{" "}
                  {row.sellerName ?? t("customers.emptyValue")}
                </div>
                {row.productNames ? (
                  <div className="line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                    {t("customers.expand.salesCols.items", { count: row.itemCount })} · {row.productNames}
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <PaymentStatusBadge status={row.paymentStatus} />
                    {methodLabel(row) ? (
                      <span className="truncate text-xs text-slate-500">{methodLabel(row)}</span>
                    ) : null}
                  </div>
                  <div className="text-right text-sm font-semibold tabular-nums">
                    {formatCurrency(Number(row.total))}
                  </div>
                </div>
                {(() => {
                  const { paid, remaining } = salesPaymentAmounts(row);
                  return (
                    <div className="flex justify-between gap-3 text-xs tabular-nums text-slate-500">
                      <span>
                        {row.kind === "return" ? t("customers.expand.salesCols.refunded") : t("customers.expand.salesCols.paid")}: {formatCurrency(Math.abs(paid))}
                      </span>
                      {remaining > 0 ? (
                        <span className="font-semibold text-er">
                          {t("customers.expand.salesCols.remaining")}: {formatCurrency(remaining)}
                        </span>
                      ) : null}
                    </div>
                  );
                })()}
              </article>
            ))}
          </div>
          <div className="hidden min-h-0 flex-1 overscroll-contain overflow-auto lg:block">
            <table className="w-full min-w-[1080px] text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="bg-canvas text-left text-xs font-semibold text-slate-500">
                  <th className="px-3 py-3">
                    {t("customers.expand.salesCols.code")}
                  </th>
                  <th className="px-3 py-3">
                    {t("customers.expand.salesCols.time")}
                  </th>
                  <th className="px-3 py-3">
                    {t("customers.expand.salesCols.seller")}
                  </th>
                  <th className="px-3 py-3 text-right">
                    {t("customers.expand.salesCols.total")}
                  </th>
                  <th className="px-3 py-3 text-right">
                    {t("customers.expand.salesCols.paid")}
                  </th>
                  <th className="px-3 py-3 text-right">
                    {t("customers.expand.salesCols.remaining")}
                  </th>
                  <th className="px-3 py-3">
                    {t("customers.expand.salesCols.payment")}
                  </th>
                  <th className="px-3 py-3">
                    {t("customers.expand.salesCols.status")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {customer.salesHistory.map((row) => (
                  <tr key={`${row.kind}-${row.id}`}>
                    <td className="px-3 py-3 font-semibold">
                      {row.kind === "order" && row.orderId ? (
                        <OrderDetailLink
                          orderId={row.orderId}
                          className="text-primary-600 hover:underline"
                        >
                          {row.code}
                        </OrderDetailLink>
                      ) : (
                        <PrintTemplateMenu
                          baseHref={`/returns/${row.id}/print`}
                          templates={returnPrintTemplates}
                          label={row.code}
                          className="text-primary-600 hover:underline"
                        />
                      )}
                      {row.productNames ? (
                        <div
                          className="mt-0.5 max-w-[260px] truncate text-xs font-normal text-slate-500"
                          title={row.productNames}
                        >
                          {t("customers.expand.salesCols.items", { count: row.itemCount })} · {row.productNames}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-slate-700 dark:text-slate-200">
                      {formatDate(row.createdAt)}
                    </td>
                    <td className="px-3 py-3">
                      {row.sellerName ?? t("customers.emptyValue")}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums font-semibold">
                      {formatCurrency(Number(row.total))}
                    </td>
                    {(() => {
                      const { paid, remaining } = salesPaymentAmounts(row);
                      return (
                        <>
                          <td className="px-3 py-3 text-right tabular-nums">
                            {formatCurrency(paid)}
                          </td>
                          <td className={cn("px-3 py-3 text-right tabular-nums", remaining > 0 ? "font-semibold text-er" : "text-slate-400")}>
                            {formatCurrency(remaining)}
                          </td>
                        </>
                      );
                    })()}
                    <td className="px-3 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <PaymentStatusBadge status={row.paymentStatus} />
                        {methodLabel(row) ? (
                          <span className="text-xs text-slate-500">{methodLabel(row)}</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <OrderStatusBadge status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

    </div>
  );
}

function CustomerDebtPanel({ customer }: { customer: CustomerRow }) {
  const t = useTranslations();
  const router = useRouter();
  const [filter, setFilter] = useState(DEFAULT_PARTNER_DEBT_FILTER);
  const rows = useMemo(
    () =>
      customer.debtLedger.filter((row) =>
        matchesPartnerDebtFilter(row, filter),
      ),
    [customer.debtLedger, filter],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PartnerDebtFilterControl value={filter} onChange={setFilter} />

      {rows.length === 0 ? (
        <div className="min-h-0 flex-1 overflow-auto">
          <EmptyPanel message={t("customers.expand.emptyDebt")} />
        </div>
      ) : (
        <>
          <div
            className="min-h-0 flex-1 divide-y divide-border-soft overflow-auto lg:hidden"
            data-mobile-audit="customer-debt"
          >
            {rows.map((row) => (
              <article
                key={`${row.kind}-${row.id}`}
                className="space-y-2 border border-border-soft p-3 first:rounded-t-card last:rounded-b-card"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {row.orderId ? (
                      <OrderDetailLink
                        orderId={row.orderId}
                        className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                      >
                        {row.code}
                      </OrderDetailLink>
                    ) : (
                      <span className="font-semibold text-primary-600">{row.code}</span>
                    )}
                    {row.receiptStatus === "cancelled" && (
                      <span className="ml-2 inline-flex rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
                        {t("financialVoucherCancellation.cancelled")}
                      </span>
                    )}
                    {row.cancellationReason && (
                      <p className="mt-1 text-xs text-slate-500">{t("financialVoucherCancellation.reasonLabel")}: {row.cancellationReason}</p>
                    )}
                  </div>
                  {row.kind === "payment" && row.receiptId && row.receiptStatus === "confirmed" && (
                    <CancelFinancialVoucherButton
                      kind="customer"
                      receiptId={row.receiptId}
                      partyId={customer.id}
                      code={row.code}
                      amount={Math.abs(row.value)}
                      onCancelled={() => router.refresh()}
                    />
                  )}
                  <span
                    className={cn(
                      "shrink-0 font-semibold tabular-nums",
                      row.value < 0
                        ? "text-ok"
                        : "text-slate-900 dark:text-slate-100",
                    )}
                  >
                    {formatCurrency(row.value)}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {formatDate(row.createdAt)} · {row.typeLabel}
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-border-soft pt-2 text-xs">
                  <span className="text-slate-500">
                    {t("customers.expand.debtCols.balance")}
                  </span>
                  <span
                    className={cn(
                      "font-semibold tabular-nums",
                      row.balance > 0 ? "text-er" : "text-slate-500",
                    )}
                  >
                    {formatCurrency(row.balance)}
                  </span>
                </div>
              </article>
            ))}
          </div>
          <div className="hidden min-h-0 flex-1 overscroll-contain overflow-auto lg:block">
            <table className="w-full min-w-[1060px] text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="bg-canvas text-left text-xs font-semibold text-slate-500">
                  <th className="px-3 py-3">
                    {t("customers.expand.debtCols.code")}
                  </th>
                  <th className="px-3 py-3">
                    {t("customers.expand.debtCols.time")}
                  </th>
                  <th className="px-3 py-3">
                    {t("customers.expand.debtCols.type")}
                  </th>
                  <th className="px-3 py-3 text-right">
                    {t("customers.expand.debtCols.value")}
                  </th>
                  <th className="px-3 py-3 text-right">
                    {t("customers.expand.debtCols.balance")}
                  </th>
                  <th className="w-[170px] px-3 py-3 text-right">
                    {t("common.actions")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-soft">
                {rows.map((row) => (
                  <tr key={`${row.kind}-${row.id}`}>
                    <td className="px-3 py-3 font-semibold">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="min-w-0">
                          {row.orderId ? (
                            <OrderDetailLink orderId={row.orderId} className="text-primary-600 hover:underline">
                              {row.code}
                            </OrderDetailLink>
                          ) : (
                            <span className="text-primary-600">{row.code}</span>
                          )}
                        </span>
                        {row.receiptStatus === "cancelled" && (
                          <span className="shrink-0 rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
                            {t("financialVoucherCancellation.cancelled")}
                          </span>
                        )}
                      </div>
                      {row.cancellationReason && <div className="mt-1 text-xs font-normal text-slate-500">{t("financialVoucherCancellation.reasonLabel")}: {row.cancellationReason}</div>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      {formatDate(row.createdAt)}
                    </td>
                    <td className="px-3 py-3">{row.typeLabel}</td>
                    <td
                      className={cn(
                        "px-3 py-3 text-right tabular-nums font-semibold",
                        row.value < 0
                          ? "text-ok"
                          : "text-slate-900 dark:text-slate-100",
                      )}
                    >
                      {formatCurrency(row.value)}
                    </td>
                    <td
                      className={cn(
                        "px-3 py-3 text-right tabular-nums font-semibold",
                        row.balance > 0 ? "text-er" : "text-slate-500",
                      )}
                    >
                      {formatCurrency(row.balance)}
                    </td>
                    <td className="px-3 py-3 text-right align-top">
                      {row.kind === "payment" && row.receiptId && row.receiptStatus === "confirmed" && (
                        <CancelFinancialVoucherButton
                          kind="customer"
                          receiptId={row.receiptId}
                          partyId={customer.id}
                          code={row.code}
                          amount={Math.abs(row.value)}
                          onCancelled={() => router.refresh()}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

    </div>
  );
}

function CustomerDetailFooter({
  customer,
  tab,
}: {
  customer: CustomerRow;
  tab: CustomerExpandTab;
}) {
  if (tab === "info") return <CustomerActionBar customer={customer} />;
  if (tab === "sales") return null;

  return (
    <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-end">
      <div className="flex flex-wrap gap-2 xl:justify-end">
        <CustomerReceivableActions
          customerId={customer.id}
          currentDebt={Number(customer.currentDebt)}
        />
      </div>
    </div>
  );
}

function CustomerActionBar({ customer }: { customer: CustomerRow }) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  async function stopCustomer() {
    if (pending) return;
    const ok = await dialog.confirm({
      description: t("customers.confirm.stop"),
      confirmLabel: t("customers.actions.stop"),
      variant: "warning",
    });
    if (!ok) return;
    setError("");
    startTransition(async () => {
      const res = await settleAction(setCustomerActive({ id: customer.id, isActive: false }));
      if (res.ok) router.refresh();
      else setError(t(res.error as never));
    });
  }

  return (
    <div>
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap gap-2">
          <ActionButton
            icon={Trash2}
            label={t("common.delete")}
            tone="danger"
            disabled
            title={t("customers.actions.deleteDisabled")}
          />
        </div>
        <div className="flex flex-wrap gap-2 xl:justify-end">
          <CustomerEdit
            customer={{
              id: customer.id,
              name: customer.name,
              phone: customer.phone,
              email: customer.email,
              zaloUserId: customer.zaloUserId,
              address: customer.address,
              addressLine: customer.addressLine,
              addressProvinceCode: customer.addressProvinceCode,
              addressWardCode: customer.addressWardCode,
              type: customer.type,
              taxCode: customer.taxCode,
              debtLimit: customer.debtLimit,
              note: customer.note,
            }}
          />
          {customer.isActive && (
            <ActionButton
              icon={Ban}
              label={t("customers.actions.stop")}
              onClick={stopCustomer}
              disabled={pending}
            />
          )}
        </div>
      </div>
      {error && <p className="mt-2 text-sm font-medium text-er">{error}</p>}
    </div>
  );
}

function CustomerFilterForm({
  filters,
  pageSize,
}: {
  filters: CustomerFilters;
  pageSize: number;
}) {
  const t = useTranslations();
  const clearHref = `${Routes.Partners}?tab=customers${filters.q ? `&q=${encodeURIComponent(filters.q)}` : ""}&size=${pageSize}`;

  return (
    <InstantFilterForm action={Routes.Partners} className="space-y-5">
      <input type="hidden" name="tab" value="customers" />
      <input type="hidden" name="size" value={pageSize} />
      {filters.q && <input type="hidden" name="q" value={filters.q} />}

      <DateRangeFilter
        title={t("customers.filters.createdAt")}
        fromName="createdFrom"
        toName="createdTo"
        fromValue={filters.createdFrom}
        toValue={filters.createdTo}
      />

      <div>
        <h3 className="mb-3 text-sm font-bold">
          {t("customers.filters.customerType")}
        </h3>
        <div className="flex flex-wrap gap-2">
          <RadioPill
            name="type"
            value=""
            checked={!filters.type}
            label={t("customers.tabs.all")}
          />
          {CUSTOMER_TYPES.map((type) => (
            <RadioPill
              key={type}
              name="type"
              value={type}
              checked={filters.type === type}
              label={t(`customers.types.${type}`)}
            />
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-bold">
          {t("customers.filters.debtStatus")}
        </h3>
        <div className="flex flex-wrap gap-2">
          <RadioPill
            name="owing"
            value=""
            checked={!filters.owing}
            label={t("customers.tabs.all")}
          />
          <RadioPill
            name="owing"
            value="1"
            checked={Boolean(filters.owing)}
            label={t("customers.tabs.owing")}
          />
        </div>
      </div>

      <DateRangeFilter
        title={t("customers.filters.lastTransaction")}
        fromName="lastTxFrom"
        toName="lastTxTo"
        fromValue={filters.lastTxFrom}
        toValue={filters.lastTxTo}
      />
      <MoneyRangeFilter
        title={t("customers.filters.totalSales")}
        fromName="totalFrom"
        toName="totalTo"
        fromValue={filters.totalFrom}
        toValue={filters.totalTo}
      />
      <MoneyRangeFilter
        title={t("customers.filters.currentDebt")}
        fromName="debtFrom"
        toName="debtTo"
        fromValue={filters.debtFrom}
        toValue={filters.debtTo}
      />

      <div className="flex gap-2 border-t border-border-soft pt-4">
        <Link
          href={clearHref}
          className={cn(
            buttonVariants({ variant: "outline", size: "sm" }),
            "h-10 rounded-lg min-h-11 min-w-11 lg:min-h-0 lg:min-w-0",
          )}
        >
          {t("customers.filters.clear")}
        </Link>
      </div>
    </InstantFilterForm>
  );
}

function DateRangeFilter({
  title,
  fromName,
  toName,
  fromValue,
  toValue,
}: {
  title: string;
  fromName: string;
  toName: string;
  fromValue?: string;
  toValue?: string;
}) {
  const t = useTranslations();

  return (
    <div>
      <h3 className="mb-3 text-sm font-bold">{title}</h3>
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <CalendarDays className="mt-2.5 h-4 w-4 text-primary-600" />
        <div className="grid gap-2">
          <DateInput
            type="date"
            name={fromName}
            defaultValue={fromValue ?? ""}
            className="h-10 rounded-lg border border-border bg-surface px-3 text-base min-h-11 lg:min-h-0 lg:text-sm min-w-11 lg:min-w-0"
            aria-label={t("customers.filters.from")}
          />
          <DateInput
            type="date"
            name={toName}
            defaultValue={toValue ?? ""}
            className="h-10 rounded-lg border border-border bg-surface px-3 text-base min-h-11 lg:min-h-0 lg:text-sm min-w-11 lg:min-w-0"
            aria-label={t("customers.filters.to")}
          />
        </div>
      </div>
    </div>
  );
}

function MoneyRangeFilter({
  title,
  fromName,
  toName,
  fromValue,
  toValue,
}: {
  title: string;
  fromName: string;
  toName: string;
  fromValue?: string;
  toValue?: string;
}) {
  const t = useTranslations();
  return (
    <div>
      <h3 className="mb-3 text-sm font-bold">{title}</h3>
      <div className="grid grid-cols-2 gap-2">
        <MoneyInput
          name={fromName}
          min={-Number.MAX_SAFE_INTEGER}
          defaultValue={fromValue ?? ""}
          placeholder={t("customers.filters.fromValue")}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-base min-h-11 lg:min-h-0 lg:text-sm min-w-11 lg:min-w-0"
        />
        <MoneyInput
          name={toName}
          min={-Number.MAX_SAFE_INTEGER}
          defaultValue={toValue ?? ""}
          placeholder={t("customers.filters.toValue")}
          className="h-10 rounded-lg border border-border bg-surface px-3 text-base min-h-11 lg:min-h-0 lg:text-sm min-w-11 lg:min-w-0"
        />
      </div>
    </div>
  );
}

function RadioPill({
  name,
  value,
  checked,
  label,
}: {
  name: string;
  value: string;
  checked: boolean;
  label: string;
}) {
  return (
    <label
      className={cn(
        "inline-flex h-11 min-w-11 cursor-pointer items-center rounded-lg border px-4 text-sm font-semibold",
        checked
          ? "border-primary-600 bg-primary-600 text-white"
          : "border-border bg-surface text-slate-600 hover:bg-surface-2",
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={checked}
        className="sr-only"
      />
      {label}
    </label>
  );
}

function HiddenFilterInputs({
  filters,
  includeQ = true,
}: {
  filters: CustomerFilters;
  includeQ?: boolean;
}) {
  return (
    <>
      {includeQ && filters.q && (
        <input type="hidden" name="q" value={filters.q} />
      )}
      {filters.type && <input type="hidden" name="type" value={filters.type} />}
      {filters.owing && <input type="hidden" name="owing" value="1" />}
      {FILTER_KEYS.map((key) => {
        const value = filters[key];
        return typeof value === "string" && value ? (
          <input key={key} type="hidden" name={key} value={value} />
        ) : null;
      })}
    </>
  );
}

function InfoField({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value?: React.ReactNode;
  icon?: LucideIcon;
}) {
  const t = useTranslations();
  return (
    <div className="border-b border-border-soft pb-2">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div
        className={cn(
          "mt-1 flex min-h-6 items-center gap-2 text-sm font-medium",
          value ? "text-slate-900 dark:text-slate-100" : "text-slate-400",
        )}
      >
        {Icon && <Icon className="h-4 w-4 text-slate-500" />}
        {value || t("customers.emptyValue")}
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "danger" | "muted" | "blue";
}) {
  return (
    <span>
      <span className="block text-slate-400">{label}</span>
      <span
        className={cn(
          "mt-0.5 block truncate font-semibold tabular-nums",
          tone === "blue"
            ? "text-primary-600"
            : tone === "danger"
            ? "text-er"
            : tone === "muted"
              ? "text-slate-500"
              : "text-slate-900 dark:text-slate-100",
        )}
      >
        {value}
      </span>
    </span>
  );
}

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="rounded-card border border-border-soft px-4 py-10 text-center text-sm font-medium text-slate-400">
      {message}
    </div>
  );
}

function ActionButton({
  icon: Icon,
  label,
  onClick,
  disabled,
  tone = "neutral",
  title,
}: {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  disabled?: boolean;
  tone?: "neutral" | "primary" | "danger";
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      className={cn(
        actionClassName,
        tone === "primary" &&
          "border-primary-600 bg-primary-600 text-white hover:border-primary-700 hover:bg-primary-700",
        tone === "danger" &&
          "border-transparent bg-transparent text-slate-600 hover:bg-red-50 hover:text-er dark:text-slate-300 dark:hover:bg-red-950/30",
        tone === "neutral" &&
          "border-border bg-surface text-slate-700 hover:bg-surface-2 dark:text-slate-200",
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
    </button>
  );
}

const actionClassName =
  "inline-flex h-10 min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 lg:min-h-0 lg:min-w-0";
