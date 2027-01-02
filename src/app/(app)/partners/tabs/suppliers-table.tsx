"use client";

import { codeFieldKeyboardProps, phoneFieldKeyboardProps } from "@/lib/mobile-keyboard";
import { settleAction } from "@/lib/settle-action";
import { DETAIL_TAB_PARAM, useUrlTab } from "@/lib/use-url-tab";
import { useMobileLoadMore, type LoadMoreSource } from "@/components/mobile-load-more";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MobileBottomSearchBar } from "@/components/mobile-bottom-bar";
import { SupplierCreateDialog, type SupplierCreateResult } from "@/components/partners/supplier-create-dialog";
import { nativeCurrency } from "./customer-mobile";
import { MobileListTotalsCard } from "@/components/partners/mobile-list-totals-card";
import { MobileSupplierDetail, MobileSupplierFilterScreen, SupplierMobileRow } from "./supplier-mobile";
import { useMemo, useState, useRef } from "react";
import Link from "next/link";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import { PurchaseDetailLink } from "@/components/purchase-detail-link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Pencil, Truck, X } from "lucide-react";
import { DataTableShell, RowPreviewModal, type DataTableColumn } from "@/components/data-table";
import { FilterTriggerButton, ListSearchFilterBar, ListSearchInput } from "@/components/list-search-filter";
import { InstantFilterForm } from "@/components/instant-filter-form";
import { Routes } from "@/lib/routes";
import { SupplierDebtDocumentLink } from "@/components/partners/supplier-debt-document-link";
import { updateModalUrlQuery } from "@/lib/modal-url-query";
import { useModalSearchParams } from "@/lib/use-modal-search-params";
import { detailReturnAction, RETURN_TO_PARAM } from "@/lib/detail-return";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import type { getSuppliers } from "@/lib/data/partners";
import { updateSupplier } from "@/lib/actions/partners";
import { SupplierQuickCreate } from "../../suppliers/supplier-form";
import { SupplierPayableActions } from "@/components/partners/supplier-payable-actions";
import { SupplierVoucherModal } from "@/components/partners/supplier-voucher-modal";
import { CancelFinancialVoucherButton } from "@/components/partners/cancel-financial-voucher-button";
import { VietnamAddressFields } from "@/components/addresses/vietnam-address-fields";
import { useAppDataQuery } from "@/components/use-app-data-query";
import {
  DEFAULT_PARTNER_DEBT_FILTER,
  PartnerDebtFilterControl,
  matchesPartnerDebtFilter,
} from "@/components/partners/partner-debt-filter";
import { useModalLayer } from "@/components/ui/use-modal-layer";

type SupplierRow = Awaited<ReturnType<typeof getSuppliers>>["rows"][number];
type SupplierSelectionRow = Pick<SupplierRow, "id" | "name" | "code" | "currentDebt">;
type SupplierDetailTab = "info" | "history" | "debt";
const SUPPLIER_DETAIL_TABS: readonly SupplierDetailTab[] = ["info", "history", "debt"];
type SupplierPreview = {
  supplier: {
    id: string;
    code: string | null;
    name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    addressLine?: string;
    addressProvinceCode?: string;
    addressWardCode?: string;
    taxCode: string | null;
    currentDebt: string;
    note: string | null;
    createdAt: string;
  };
  purchases: Array<{
    id: string;
    code: string;
    status: string;
    total: string;
    amountPaid: string;
    createdAt: string;
    itemCount: number;
  }>;
  purchaseReturns: Array<{
    id: string;
    code: string;
    status: string;
    settlementStatus: string;
    totalRefund: string;
    refundAmount: string;
    debtAmount: string;
    createdAt: string;
  }>;
  payables: {
    currentDebt: number;
    lastReconciledAt: string | null;
    bankAccounts: Array<{
      id: string;
      bankCode: string;
      accountNumber: string;
      accountName: string;
      isDefault: boolean;
    }>;
    invoices: Array<{ id: string; code: string; createdAt: string; total: number; amountPaid: number; remaining: number }>;
    ledger: SupplierDebtRow[];
  } | null;
};
type SupplierHistoryRow = {
  id: string;
  kind: "purchase" | "return";
  code: string;
  createdAt: string;
  total: number;
  debtChange: number;
  itemCount?: number;
  status: string;
};
type SupplierDraft = {
  name: string;
  phone: string;
  email: string;
  address: string;
  addressLine: string;
  addressProvinceCode: string;
  addressWardCode: string;
  taxCode: string;
  note: string;
};
type SupplierDebtRow = {
  id: string;
  kind: "purchase" | "return" | "payment" | "payment_cancellation" | "adjustment";
  code: string;
  purchaseOrderId: string | null;
  createdAt: string;
  typeLabel: string;
  value: number;
  balance: number;
  reason: string | null;
  receiptId?: string | null;
  receiptStatus?: string | null;
  entryId?: string | null;
  cancellationReason?: string | null;
};

const DETAIL_TABS: SupplierDetailTab[] = ["info", "history", "debt"];
type SupplierDebtFilter = "" | "owing" | "clear";

async function loadSupplierPreview(id: string, signal: AbortSignal): Promise<SupplierPreview> {
  const response = await fetch(`/api/suppliers/${encodeURIComponent(id)}/preview`, { cache: "no-store", signal });
  const payload = await response.json();
  if (!response.ok || !payload.ok) throw new Error("errors.serverError");
  return payload.data as SupplierPreview;
}

export function SuppliersTable({
  rows: serverRows,
  loadMore,
  totalDebt,
  totalPurchase,
  query,
  owing,
  pageSize,
  initialDetailSupplier = null,
}: {
  rows: SupplierRow[];
  /** Phones: append further pages automatically (desktop keeps pagination). */
  loadMore?: LoadMoreSource<SupplierRow>;
  totalDebt: number;
  totalPurchase: number;
  query: string;
  owing: SupplierDebtFilter;
  pageSize: number;
  initialDetailId?: string | null;
  initialDetailSupplier?: SupplierSelectionRow | null;
}) {
  const { rows, footer: loadMoreFooter } = useMobileLoadMore(serverRows, loadMore, (row) => row.id);
  const t = useTranslations();
  const router = useRouter();
  const searchParams = useModalSearchParams();
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftDebtFilter, setDraftDebtFilter] = useState<SupplierDebtFilter>(owing);
  const selectedSupplierId = searchParams.get("detailSupplierId");
  // A voucher link (from the debt tab) reopens the profile on that tab.
  const [detailTab, setDetailTab] = useUrlTab<SupplierDetailTab>(DETAIL_TAB_PARAM, SUPPLIER_DETAIL_TABS, searchParams.get("detailVoucherId") ? "debt" : "info");
  const phone = usePhoneLayout();
  const [createOpen, setCreateOpen] = useState(false);
  const [createdSupplier, setCreatedSupplier] = useState<SupplierCreateResult | null>(null);
  const selectedSupplier = rows.find((row) => row.id === selectedSupplierId)
    ?? (initialDetailSupplier?.id === selectedSupplierId ? initialDetailSupplier : null)
    ?? (createdSupplier?.id === selectedSupplierId && createdSupplier
      ? { id: createdSupplier.id, name: createdSupplier.name, code: null, currentDebt: "0" }
      : null);
  const { state: preview, refresh: refreshPreview } = useAppDataQuery(selectedSupplier?.id ?? null, loadSupplierPreview);
  const [draft, setDraft] = useState<SupplierDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const layerSurfaceRef = useRef<HTMLElement>(null);
  useModalLayer({ open: filterOpen, onEscape: () => setFilterOpen(false), elementRef: layerSurfaceRef });

  function openFilters() {
    setDraftDebtFilter(owing);
    setFilterOpen(true);
  }

  function applyDebtFilter(value: SupplierDebtFilter) {
    const next = new URLSearchParams(searchParams.toString());
    next.set("tab", "suppliers");
    next.set("size", String(pageSize));
    next.delete("page");
    if (value) next.set("owing", value);
    else next.delete("owing");
    router.replace(`${Routes.Partners}?${next.toString()}`, { scroll: false });
    setFilterOpen(false);
  }
  function openSupplier(row: SupplierRow) {
    updateModalUrlQuery({
      tab: "suppliers",
      [DETAIL_TAB_PARAM]: null,
      detailSupplierId: row.id,
      detailCustomerId: null,
    }, "push");
  }
  const columns: DataTableColumn<SupplierRow>[] = [
    {
      key: "name",
      label: t("suppliers.cols.name"),
      required: true,
      width: "360px",
      wrap: true,
      render: (row) => (
        <PartnerDetailLink
          kind="supplier"
          partnerId={row.id}
          name={row.name}
          openInCurrentTab
          className="block w-full whitespace-normal break-words font-semibold"
        />
      ),
    },
    { key: "code", label: t("customers.cols.code"), defaultVisible: true, render: (row) => <span className="text-slate-500">{row.code}</span> },
    { key: "phone", label: t("customers.cols.phone"), defaultVisible: true, render: (row) => <span className="text-slate-500">{row.phone ?? "—"}</span> },
    { key: "tax", label: t("customers.fields.taxCode"), defaultVisible: false, render: (row) => <span className="text-slate-500">{row.taxCode ?? "—"}</span> },
    {
      key: "debt",
      label: t("suppliers.cols.debt"),
      defaultVisible: true,
      align: "right",
      // Negative = the store has paid ahead / holds supplier credit.
      cellClassName: (row) => Math.round(Number(row.currentDebt)) > 0 ? "font-semibold text-er" : Math.round(Number(row.currentDebt)) < 0 ? "font-semibold text-slate-600" : "text-slate-400",
      render: (row) => Math.round(Number(row.currentDebt)) !== 0 ? formatCurrency(Number(row.currentDebt)) : "—",
    },
    {
      key: "totalPurchase",
      label: t("suppliers.cols.totalPurchase"),
      defaultVisible: true,
      align: "right",
      width: "180px",
      cellClassName: "font-semibold text-primary-600",
      render: (row) => formatCurrency(Number(row.totalPurchase)),
    },
  ];

  function closeSupplier() {
    setDetailTab("info");
    const back = detailReturnAction(searchParams.get(RETURN_TO_PARAM));
    if (back.kind === "back") router.back();
    else if (back.kind === "replace") router.replace(back.href, { scroll: false });
    else updateModalUrlQuery({ detailSupplierId: null, [DETAIL_TAB_PARAM]: null });
    setDraft(null);
    setEditing(false);
    setSaving(false);
    setSaveError("");
  }

  function startEditing() {
    if (!preview?.data) return;
    setDraft(toSupplierDraft(preview.data.supplier));
    setSaveError("");
    setEditing(true);
  }

  function cancelEditing() {
    if (preview?.data) setDraft(toSupplierDraft(preview.data.supplier));
    setSaveError("");
    setEditing(false);
  }

  async function saveSupplier() {
    if (!preview?.data || !draft || saving) return;
    if (!draft.name.trim()) {
      setSaveError(t("validation.required"));
      return;
    }

    setSaving(true);
    setSaveError("");
    const result = await settleAction(updateSupplier({
      id: preview.data.supplier.id,
      name: draft.name.trim(),
      phone: draft.phone,
      email: draft.email,
      address: draft.address,
      addressLine: draft.addressLine,
      addressProvinceCode: draft.addressProvinceCode,
      addressWardCode: draft.addressWardCode,
      taxCode: draft.taxCode,
      note: draft.note,
    }));
    setSaving(false);

    if (!result.ok) {
      setSaveError(t(result.error as never));
      return;
    }

    setEditing(false);
    await refreshPreview();
    router.refresh();
  }

  async function refreshSelectedSupplier() {
    await refreshPreview();
    router.refresh();
  }

  const searchBar = (onCreate?: () => void) => (
    <ListSearchFilterBar
      search={(
        <InstantFilterForm action={Routes.Partners}>
          <input type="hidden" name="tab" value="suppliers" />
          <input type="hidden" name="size" value={pageSize} />
          {owing && <input type="hidden" name="owing" value={owing} />}
          <ListSearchInput
            name="q"
            defaultValue={query}
            placeholder={onCreate ? t("mobile.suppliers.searchPrompt") : t("suppliers.searchPlaceholder")}
            aria-label={t("common.search")}
          />
        </InstantFilterForm>
      )}
      mobileAction={onCreate ? { label: t("mobile.suppliers.add"), onClick: onCreate } : undefined}
      filter={(
        <FilterTriggerButton
          onClick={openFilters}
          label={t("suppliers.filter.button")}
          active={Boolean(owing)}
          hideLabelOnSmallScreens
        />
      )}
    />
  );
  const previewData = preview?.data ?? null;
  const activity = previewData ? supplierActivity(previewData) : null;

  return (
    <>
      {/* Phones: LumaListTotalsCard above the plain list (SuppliersView). */}
      <MobileListTotalsCard
        large
        metrics={[
          { id: "purchase", title: t("mobile.suppliers.totalPurchase"), value: nativeCurrency(totalPurchase), tone: "text-ios-accent" },
          { id: "debt", title: t("mobile.suppliers.totalDebt"), value: nativeCurrency(totalDebt), tone: totalDebt > 0 ? "text-ios-red" : "text-ios-label-secondary" },
        ]}
      />
      <DataTableShell
        tableId="partners.suppliers"
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        onRowClick={openSupplier}
        rowClickMode="row"
        minWidth="1040px"
        summaryCells={[
          { key: "totalPurchase", content: <span className="font-semibold text-primary-600">{formatCurrency(totalPurchase)}</span> },
          { key: "debt", content: formatCurrency(totalDebt) },
        ]}
        empty={(
          <div className="rounded-card border border-dashed border-border bg-surface p-12 text-center text-slate-400">
            <Truck className="mx-auto mb-3 h-10 w-10 opacity-60" />
            <p className="font-medium">{t("suppliers.empty")}</p>
          </div>
        )}
        toolbar={(
          <div className="flex w-full flex-col gap-3 max-lg:hidden sm:flex-row sm:items-center">
            {searchBar()}
            <div className="shrink-0">
              <SupplierQuickCreate />
            </div>
          </div>
        )}
        mobileListClassName="max-lg:-mx-ios-inset max-lg:space-y-0 max-lg:bg-surface"
        mobileRowClassName="max-lg:rounded-none max-lg:border-0 max-lg:bg-[linear-gradient(var(--color-border),var(--color-border))] max-lg:bg-[length:calc(100%-70px)_1px] max-lg:bg-right-bottom max-lg:bg-no-repeat"
        renderMobileRow={({ row }) => <SupplierMobileRow supplier={row} onOpen={() => openSupplier(row)} />}
      />
      {loadMoreFooter}
      <MobileBottomSearchBar>{searchBar(() => setCreateOpen(true))}</MobileBottomSearchBar>
      <SupplierCreateDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(created) => {
          setCreateOpen(false);
          setCreatedSupplier(created);
          // SuppliersView pushes the new supplier's profile.
          updateModalUrlQuery({ tab: "suppliers", [DETAIL_TAB_PARAM]: null, detailSupplierId: created.id, detailCustomerId: null }, "push");
          router.refresh();
        }}
      />
      <SupplierVoucherModal
        // Open after the supplier profile has loaded so it stays on top of it.
        supplierId={previewData?.supplier.id === selectedSupplierId ? selectedSupplierId : null}
        voucherId={searchParams.get("detailVoucherId")}
        onClose={() => updateModalUrlQuery({ detailVoucherId: null })}
        onChanged={refreshPreview}
      />
      {phone && filterOpen && (
        <MobileSupplierFilterScreen value={owing} onApply={applyDebtFilter} onClose={() => setFilterOpen(false)} />
      )}
      {phone && selectedSupplier && (
        <MobileSupplierDetail
          summary={{ ...selectedSupplier, phone: previewData?.supplier.phone ?? rows.find((row) => row.id === selectedSupplier.id)?.phone ?? null }}
          profile={previewData?.supplier ?? null}
          transactionCount={activity?.history.filter((row) => row.status !== "cancelled").length ?? 0}
          payables={previewData?.payables ?? null}
          loading={Boolean(preview?.loading)}
          error={preview?.error ?? null}
          onBack={closeSupplier}
          onChanged={refreshSelectedSupplier}
          history={activity?.history ?? null}
          debtLedger={activity?.debtRows ?? null}
        />
      )}

      {filterOpen && !phone && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/40"
          role="presentation"
          onMouseDown={() => setFilterOpen(false)}
        >
          <aside ref={layerSurfaceRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="supplier-filter-title"
            className="ml-auto flex h-[100dvh] w-full max-w-none flex-col overflow-hidden bg-surface shadow-2xl lg:h-full lg:max-w-md lg:overflow-visible"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-start border-b border-border px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-4 lg:px-6 lg:py-5">
              <div className="min-w-0 flex-1">
                <h2
                  id="supplier-filter-title"
                  className="text-lg font-extrabold text-slate-900 dark:text-slate-100"
                >
                  {t("suppliers.filter.title")}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {t("suppliers.filter.description")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                aria-label={t("common.close")}
                className="ml-3 inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-400 transition hover:bg-surface-2 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 lg:px-6 lg:py-6">
              <h3 className="mb-3 text-sm font-bold text-slate-800 dark:text-slate-100">
                {t("suppliers.filter.debtStatus")}
              </h3>
              <div className="flex flex-wrap gap-2">
                {([
                  ["", t("suppliers.filter.allDebt")],
                  ["owing", t("suppliers.filter.owing")],
                  ["clear", t("suppliers.filter.clear")],
                ] as const).map(([value, label]) => (
                  <button
                    key={value || "all"}
                    type="button"
                    aria-pressed={draftDebtFilter === value}
                    onClick={() => setDraftDebtFilter(value)}
                    className={cn(
                      "inline-flex min-h-11 min-w-11 items-center rounded-full border px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
                      draftDebtFilter === value
                        ? "border-primary-600 bg-primary-600 text-white"
                        : "border-border bg-surface text-slate-600 hover:bg-surface-2",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex shrink-0 gap-2 border-t border-border px-4 py-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] lg:px-6 lg:py-4 lg:pb-4">
              <button
                type="button"
                onClick={() => setDraftDebtFilter("")}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-border px-4 text-sm font-bold text-slate-600 transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 min-w-11 lg:min-w-0 min-w-11 lg:min-w-0"
              >
                {t("suppliers.filter.reset")}
              </button>
              <button
                type="button"
                onClick={() => applyDebtFilter(draftDebtFilter)}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-primary-600 px-4 text-sm font-bold text-white transition hover:bg-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 min-w-11 lg:min-w-0 min-w-11 lg:min-w-0"
              >
                {t("suppliers.filter.apply")}
              </button>
            </div>
          </aside>
        </div>
      )}

      <RowPreviewModal
        open={Boolean(selectedSupplierId) && !phone}
        onClose={closeSupplier}
        title={preview?.data?.supplier.name ?? selectedSupplier?.name ?? t("suppliers.title")}
        subtitle={selectedSupplier ? `${preview?.data?.supplier.code ?? selectedSupplier.code ?? "—"} · ${t("suppliers.cols.debt")}: ${formatCurrency(Number(preview?.data?.supplier.currentDebt ?? selectedSupplier.currentDebt))}` : undefined}
        closeLabel={t("common.close")}
        bodyClassName="flex flex-col !overflow-hidden"
        footer={preview?.data && (
          <div className="flex flex-wrap justify-end gap-2">
            {!editing && detailTab === "debt" && preview.data.payables && (
              <SupplierPayableActions
                supplierId={preview.data.supplier.id}
                overview={preview.data.payables}
                onChanged={refreshSelectedSupplier}
              />
            )}
            {editing ? (
              <>
                <button type="button" onClick={cancelEditing} disabled={saving} className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-semibold text-slate-600 hover:bg-surface-2 disabled:opacity-50 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0">
                  {t("common.cancel")}
                </button>
                <button type="button" onClick={saveSupplier} disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0">
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t("common.save")}
                </button>
              </>
            ) : (
              <button type="button" onClick={startEditing} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold text-primary-600 hover:bg-surface-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0">
                <Pencil className="h-4 w-4" />
                {t("common.edit")}
              </button>
            )}
          </div>
        )}
      >
        {!selectedSupplier ? <div className="p-8 text-center text-sm text-slate-500">{t("errors.notFound")}</div> : preview?.loading ? (
          <div className="grid min-h-64 place-items-center text-sm font-semibold text-slate-500">
            <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> {t("common.loading")}</span>
          </div>
        ) : preview?.error ? (
          <div className="rounded-card border border-dashed border-border px-4 py-10 text-center text-sm font-medium text-er">{t(preview.error as never)}</div>
        ) : preview?.data ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            {saveError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-400">{saveError}</div>}
            <SupplierDetailTabs
              preview={preview.data}
              draft={draft ?? toSupplierDraft(preview.data.supplier)}
              editing={editing}
              tab={detailTab}
              onTabChange={setDetailTab}
              onDebtChanged={() => refreshPreview()}
              onDraftChange={(field, value) => setDraft((current) => current ? { ...current, [field]: value } : current)}
            />
          </div>
        ) : null}
      </RowPreviewModal>
    </>
  );
}

/** Purchase/return history and the payables ledger shown in the detail. */
function supplierActivity(preview: SupplierPreview) {
  const history: SupplierHistoryRow[] = [
    ...preview.purchases.map((purchase) => ({
      id: purchase.id,
      kind: "purchase" as const,
      code: purchase.code,
      createdAt: purchase.createdAt,
      total: Number(purchase.total),
      debtChange: ["cancelled", "draft"].includes(purchase.status) ? 0 : Math.max(0, Number(purchase.total) - Number(purchase.amountPaid)),
      itemCount: purchase.itemCount,
      status: purchase.status,
    })),
    ...preview.purchaseReturns.map((purchaseReturn) => ({
      id: purchaseReturn.id,
      kind: "return" as const,
      code: purchaseReturn.code,
      createdAt: purchaseReturn.createdAt,
      total: Number(purchaseReturn.totalRefund),
      debtChange: purchaseReturn.status === "completed" ? -Number(purchaseReturn.debtAmount) : 0,
      status: purchaseReturn.status,
    })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const debtRows: SupplierDebtRow[] = preview.payables?.ledger ?? history
    .filter((row) => row.debtChange !== 0)
    .reduce<{ balance: number; rows: SupplierDebtRow[] }>(
      (state, row) => ({
        balance: state.balance - row.debtChange,
        rows: [...state.rows, {
          id: row.id,
          kind: row.kind,
          code: row.code,
          purchaseOrderId: row.kind === "purchase" ? row.id : null,
          createdAt: row.createdAt,
          typeLabel: row.kind === "purchase" ? "Nhập hàng" : "Trả hàng",
          value: row.debtChange,
          balance: state.balance,
          reason: null,
        }],
      }),
      { balance: Number(preview.supplier.currentDebt), rows: [] },
    ).rows;
  return { history, debtRows };
}

function SupplierDetailTabs({
  preview,
  draft,
  editing,
  tab,
  onTabChange,
  onDebtChanged,
  onDraftChange,
}: {
  preview: SupplierPreview;
  draft: SupplierDraft;
  editing: boolean;
  tab: SupplierDetailTab;
  onTabChange: (tab: SupplierDetailTab) => void;
  onDebtChanged: () => void | Promise<void>;
  onDraftChange: (field: keyof SupplierDraft, value: string) => void;
}) {
  const t = useTranslations();
  const visibleTab: SupplierDetailTab = editing ? "info" : tab;

  const { history, debtRows } = supplierActivity(preview);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center gap-6 overflow-x-auto overscroll-x-contain border-b border-border-soft text-sm font-semibold text-slate-500 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {DETAIL_TABS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => { if (!editing || key === "info") onTabChange(key); }}
            disabled={editing && key !== "info"}
            className={cn(
              "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center border-b-2 px-2 transition-colors lg:min-h-0 lg:min-w-0 lg:pb-2",
              visibleTab === key ? "border-primary-600 text-primary-600" : "border-transparent hover:text-slate-800 dark:hover:text-slate-200",
              editing && key !== "info" && "cursor-not-allowed opacity-40",
            )}
          >
            {t(`suppliers.details.tabs.${key}`)}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-hidden pt-4">
        {visibleTab === "info" && <SupplierInfoPanel supplier={preview.supplier} draft={draft} editing={editing} onDraftChange={onDraftChange} />}
        {visibleTab === "history" && <SupplierHistoryPanel rows={history} />}
        {visibleTab === "debt" && <SupplierDebtPanel rows={debtRows} supplierId={preview.supplier.id} onChanged={onDebtChanged} />}
      </div>
    </div>
  );
}

function SupplierInfoPanel({
  supplier,
  draft,
  editing,
  onDraftChange,
}: {
  supplier: SupplierPreview["supplier"];
  draft: SupplierDraft;
  editing: boolean;
  onDraftChange: (field: keyof SupplierDraft, value: string) => void;
}) {
  const t = useTranslations();
  const inputClassName = "h-10 min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm focus:border-primary-500 focus:outline-none lg:min-h-0";
  const labelClassName = "mb-1.5 block text-xs font-semibold text-slate-500";

  return (
    <div className="h-full space-y-5 overflow-auto pr-1">
      {editing ? (
        <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
          <label>
            <span className={labelClassName}>{t("suppliers.cols.name")}</span>
            <input autoFocus className={inputClassName} value={draft.name} onChange={(event) => onDraftChange("name", event.target.value)} />
          </label>
          <Info label={t("customers.cols.code")} value={supplier.code ?? "—"} />
          <label>
            <span className={labelClassName}>{t("customers.cols.phone")}</span>
            <input className={inputClassName} {...phoneFieldKeyboardProps} value={draft.phone} onChange={(event) => onDraftChange("phone", event.target.value)} />
          </label>
          <label>
            <span className={labelClassName}>Email</span>
            <input type="email" className={inputClassName} value={draft.email} onChange={(event) => onDraftChange("email", event.target.value)} />
          </label>
          <VietnamAddressFields
            idPrefix="supplier-quick-edit-address"
            className="md:col-span-2"
            value={{
              addressLine: draft.addressLine,
              addressProvinceCode: draft.addressProvinceCode,
              addressWardCode: draft.addressWardCode,
            }}
            onChange={(value) => {
              onDraftChange("addressLine", value.addressLine);
              onDraftChange("addressProvinceCode", value.addressProvinceCode);
              onDraftChange("addressWardCode", value.addressWardCode);
            }}
          />
          <label>
            <span className={labelClassName}>{t("customers.fields.taxCode")}</span>
            <input className={inputClassName} {...codeFieldKeyboardProps} value={draft.taxCode} onChange={(event) => onDraftChange("taxCode", event.target.value)} />
          </label>
          <label className="md:col-span-2">
            <span className={labelClassName}>{t("customers.fields.note")}</span>
            <textarea className={cn(inputClassName, "min-h-24 resize-y py-2")} value={draft.note} onChange={(event) => onDraftChange("note", event.target.value)} />
          </label>
          <Info label={t("suppliers.details.createdAt")} value={formatDate(supplier.createdAt)} />
        </div>
      ) : (
        <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
          <Info label={t("suppliers.cols.name")} value={supplier.name} />
          <Info label={t("customers.cols.code")} value={supplier.code ?? "—"} />
          <Info label={t("customers.cols.phone")} value={supplier.phone ?? "—"} />
          <Info label="Email" value={supplier.email ?? "—"} />
          <Info label={t("customers.fields.address")} value={supplier.address ?? "—"} />
          <Info label={t("customers.fields.taxCode")} value={supplier.taxCode ?? "—"} />
          <Info label={t("customers.fields.note")} value={supplier.note ?? "—"} />
          <Info label={t("suppliers.details.createdAt")} value={formatDate(supplier.createdAt)} />
        </div>
      )}
      <div className="rounded-card border border-warn/20 bg-warn-soft px-4 py-3">
        <div className="text-xs font-semibold text-warn">{t("suppliers.cols.debt")}</div>
        <div className="mt-1 text-xl font-bold tabular-nums text-warn">{formatCurrency(Number(supplier.currentDebt))}</div>
      </div>
    </div>
  );
}

function toSupplierDraft(supplier: SupplierPreview["supplier"]): SupplierDraft {
  return {
    name: supplier.name,
    phone: supplier.phone ?? "",
    email: supplier.email ?? "",
    address: supplier.address ?? "",
    addressLine: supplier.addressLine || supplier.address || "",
    addressProvinceCode: supplier.addressProvinceCode ?? "",
    addressWardCode: supplier.addressWardCode ?? "",
    taxCode: supplier.taxCode ?? "",
    note: supplier.note ?? "",
  };
}

function SupplierHistoryPanel({ rows }: { rows: SupplierHistoryRow[] }) {
  const t = useTranslations();
  if (rows.length === 0) return <div className="h-full overflow-auto"><EmptyPanel message={t("suppliers.details.emptyHistory")} /></div>;

  return (
    <>
    <div className="h-full divide-y divide-border-soft overflow-auto rounded-card border border-border-soft lg:hidden" data-mobile-audit="supplier-history">
      {rows.map((row) => (
        <article key={`${row.kind}-${row.id}`} className="space-y-2 p-3 text-sm">
          <div className="flex items-start justify-between gap-3">
            {row.kind === "purchase" ? (
              <PurchaseDetailLink
                purchaseId={row.id}
                className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                {row.code}
              </PurchaseDetailLink>
            ) : (
              <Link
                href={`${Routes.PurchaseReturns}?q=${encodeURIComponent(row.code)}`}
                className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
              >
                {row.code}
              </Link>
            )}
            <SupplierHistoryStatus row={row} />
          </div>
          <div className="text-xs text-slate-500">{formatDate(row.createdAt)} · {t(`suppliers.details.types.${row.kind}`)}</div>
          <div className="flex items-end justify-between gap-3">
            <span className="text-xs text-slate-500">{t("suppliers.details.historyCols.items")}: {row.itemCount ?? "—"}</span>
            <span className="font-semibold tabular-nums">{formatCurrency(row.total)}</span>
          </div>
        </article>
      ))}
    </div>
    <div className="hidden h-full overscroll-contain overflow-auto rounded-card border border-border-soft lg:block">
      <table className="w-full min-w-[800px] text-sm">
        <thead className="sticky top-0 z-10">
          <tr className="bg-canvas text-left text-xs font-semibold text-slate-500">
            <th className="px-3 py-3">{t("suppliers.details.historyCols.code")}</th>
            <th className="px-3 py-3">{t("suppliers.details.historyCols.time")}</th>
            <th className="px-3 py-3">{t("suppliers.details.historyCols.type")}</th>
            <th className="px-3 py-3 text-right">{t("suppliers.details.historyCols.items")}</th>
            <th className="px-3 py-3 text-right">{t("suppliers.details.historyCols.total")}</th>
            <th className="px-3 py-3">{t("suppliers.details.historyCols.status")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-soft">
          {rows.map((row) => (
            <tr key={`${row.kind}-${row.id}`} className="hover:bg-surface-2">
              <td className="px-3 py-3 font-semibold">
                {row.kind === "purchase" ? (
                  <PurchaseDetailLink purchaseId={row.id} className="text-primary-600 hover:underline">
                    {row.code}
                  </PurchaseDetailLink>
                ) : (
                  <Link href={`${Routes.PurchaseReturns}?q=${encodeURIComponent(row.code)}`} className="text-primary-600 hover:underline">
                    {row.code}
                  </Link>
                )}
              </td>
              <td className="whitespace-nowrap px-3 py-3 text-slate-500">{formatDate(row.createdAt)}</td>
              <td className="px-3 py-3">{t(`suppliers.details.types.${row.kind}`)}</td>
              <td className="px-3 py-3 text-right tabular-nums text-slate-500">{row.itemCount ?? "—"}</td>
              <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatCurrency(row.total)}</td>
              <td className="px-3 py-3"><SupplierHistoryStatus row={row} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

function SupplierDebtPanel({ rows, supplierId, onChanged }: { rows: SupplierDebtRow[]; supplierId: string; onChanged: () => void | Promise<void> }) {
  const t = useTranslations();
  const [filter, setFilter] = useState(DEFAULT_PARTNER_DEBT_FILTER);
  const visibleRows = useMemo(
    () => rows.filter((row) => matchesPartnerDebtFilter(row, filter)),
    [filter, rows],
  );
  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <PartnerDebtFilterControl value={filter} onChange={setFilter} />
      {visibleRows.length === 0 ? (
        <div className="min-h-0 flex-1 overflow-auto"><EmptyPanel message={t("suppliers.details.emptyDebt")} /></div>
      ) : (
        <>
        <div className="min-h-0 flex-1 divide-y divide-border-soft overflow-auto rounded-card border border-border-soft lg:hidden" data-mobile-audit="supplier-debt">
          {visibleRows.map((row) => (
            <article key={`${row.kind}-${row.id}`} className="space-y-2 p-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <SupplierDebtDocumentLink row={row} supplierId={supplierId} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary-600 hover:underline lg:min-h-0 lg:min-w-0">{row.code}</SupplierDebtDocumentLink>
                  {row.receiptStatus === "cancelled" && <span className="ml-2 inline-flex rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">{t("financialVoucherCancellation.cancelled")}</span>}
                  <div className="mt-0.5 text-xs text-slate-500">{formatDate(row.createdAt)} · {row.typeLabel}{row.reason ? ` · ${row.reason}` : ""}</div>
                  {row.cancellationReason && <div className="mt-1 text-xs text-slate-500">{t("financialVoucherCancellation.reasonLabel")}: {row.cancellationReason}</div>}
                </div>
                <div className={cn("shrink-0 font-semibold tabular-nums", row.value < 0 ? "text-ok" : "text-warn")}>
                  {row.value > 0 ? "+" : "−"}{formatCurrency(Math.abs(row.value))}
                </div>
              </div>
              {row.kind === "payment" && row.receiptId && row.receiptStatus === "confirmed" && <CancelFinancialVoucherButton kind="supplier" receiptId={row.receiptId} partyId={supplierId} code={row.code} amount={Math.abs(row.value)} onCancelled={onChanged} />}
              {row.kind === "adjustment" && row.entryId === row.id && row.receiptStatus === "confirmed" && <CancelFinancialVoucherButton kind="supplierAdjustment" entryId={row.entryId} partyId={supplierId} code={row.code} amount={Math.abs(row.value)} onCancelled={onChanged} />}
              <div className="flex items-center justify-between gap-3 border-t border-border-soft pt-2 text-xs">
                <span className="text-slate-500">{t("suppliers.details.debtCols.balance")}</span>
                <span className="font-semibold tabular-nums">{formatCurrency(row.balance)}</span>
              </div>
            </article>
          ))}
        </div>
        <div className="hidden min-h-0 flex-1 overscroll-contain overflow-auto rounded-card border border-border-soft lg:block">
          <table className="w-full min-w-[920px] text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="bg-canvas text-left text-xs font-semibold text-slate-500">
                <th className="px-3 py-3">{t("suppliers.details.debtCols.code")}</th>
                <th className="px-3 py-3">{t("suppliers.details.debtCols.time")}</th>
                <th className="px-3 py-3">{t("suppliers.details.debtCols.type")}</th>
                <th className="px-3 py-3 text-right">{t("suppliers.details.debtCols.change")}</th>
                <th className="px-3 py-3 text-right">{t("suppliers.details.debtCols.balance")}</th>
                <th className="w-[170px] px-3 py-3 text-right">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-soft">
              {visibleRows.map((row) => (
                <tr key={`${row.kind}-${row.id}`}>
                  <td className="px-3 py-3 font-semibold text-primary-600">
                    <div className="flex items-center gap-2">
                      <SupplierDebtDocumentLink row={row} supplierId={supplierId} className="hover:underline">{row.code}</SupplierDebtDocumentLink>
                      {row.receiptStatus === "cancelled" && <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">{t("financialVoucherCancellation.cancelled")}</span>}
                    </div>
                    {row.cancellationReason && <div className="mt-1 text-xs font-normal text-slate-500">{t("financialVoucherCancellation.reasonLabel")}: {row.cancellationReason}</div>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-500">{formatDate(row.createdAt)}</td>
                  <td className="px-3 py-3">{row.typeLabel}{row.reason ? <div className="text-xs text-slate-500">{row.reason}</div> : null}</td>
                  <td className={cn("px-3 py-3 text-right font-semibold tabular-nums", row.value < 0 ? "text-ok" : "text-warn")}>
                    {row.value > 0 ? "+" : "−"}{formatCurrency(Math.abs(row.value))}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatCurrency(row.balance)}</td>
                  <td className="px-3 py-3 text-right align-top">
                    {row.kind === "payment" && row.receiptId && row.receiptStatus === "confirmed" && (
                      <CancelFinancialVoucherButton
                        kind="supplier"
                        receiptId={row.receiptId}
                        partyId={supplierId}
                        code={row.code}
                        amount={Math.abs(row.value)}
                        onCancelled={onChanged}
                      />
                    )}
                    {row.kind === "adjustment" && row.entryId === row.id && row.receiptStatus === "confirmed" && (
                      <CancelFinancialVoucherButton
                        kind="supplierAdjustment"
                        entryId={row.entryId}
                        partyId={supplierId}
                        code={row.code}
                        amount={Math.abs(row.value)}
                        onCancelled={onChanged}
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

function SupplierHistoryStatus({ row }: { row: SupplierHistoryRow }) {
  const t = useTranslations();
  const label = row.kind === "purchase"
    ? t(`purchases.status.${row.status}` as never)
    : t(`purchaseReturns.status.${row.status}` as never);
  return (
    <span className={cn(
      "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
      ["cancelled", "draft"].includes(row.status) ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok",
    )}>
      {label}
    </span>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-b border-border-soft pb-2">
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className="mt-1 min-h-6 text-sm font-medium">{value}</div>
    </div>
  );
}

function EmptyPanel({ message }: { message: string }) {
  return (
    <div className="rounded-card border border-dashed border-border px-4 py-10 text-center text-sm font-medium text-slate-400">
      {message}
    </div>
  );
}
