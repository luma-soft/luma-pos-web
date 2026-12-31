import { Suspense } from "react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Plus, Truck } from "lucide-react";
import { Routes } from "@/lib/routes";
import { getPurchase, getPurchaseFormOptions, getPurchases } from "@/lib/data/inventory";
import { Pagination } from "@/components/pagination";
import { DesktopPagination } from "@/components/mobile-load-more";
import { loadPurchasesPage } from "./load-more-actions";
import { parsePageSize } from "@/lib/pagination";
import { InstantFilterForm } from "@/components/instant-filter-form";
import { TableSkeleton } from "@/components/table-skeleton";
import { PurchasesTable } from "./purchases-table";
import { getPrintTemplatesForDoc } from "@/lib/print/template";
import { InventoryFilterDrawer } from "./inventory-filter-drawer";
import { ListPrimaryActionProvider, ListSearchFilterBar, ListSearchInput } from "@/components/list-search-filter";
import { requireStoreContext } from "@/lib/auth/store-context";

type SP = Record<string, string | undefined>;
const PSTATUS = ["", "draft", "received", "returned", "cancelled"] as const;

export async function PurchasesTab({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <Suspense fallback={<TableSkeleton cols={8} rows={10} />}>
        <PurchasesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** List filters shared by the server page and the phone load-more action. */
export function purchasesListFilters(params: SP) {
  const status = PSTATUS.includes(params.status as typeof PSTATUS[number]) ? (params.status ?? "") : "";
  return { q: params.q, status: status || undefined, supplierId: params.supplierId, productId: params.productId || undefined, from: params.from, to: params.to, debtOnly: params.debtOnly === "1" };
}

async function PurchasesContent({ searchParams }: { searchParams: SP }) {
  const context = await requireStoreContext();
  const t = await getTranslations();
  const params = searchParams;
  const page = Number(params.page) || 1;
  const pageSize = parsePageSize(params.size);
  const [{ rows, total, pageCount }, printTemplates, options] = await Promise.all([
    getPurchases(context.storeId, { ...purchasesListFilters(params), page, pageSize }),
    getPrintTemplatesForDoc(context.storeId, "purchase"),
    getPurchaseFormOptions(context.storeId),
  ]);

  const detailPurchaseId = params.detailPurchaseId;
  const detailPurchase = detailPurchaseId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(detailPurchaseId)
    ? rows.find((row) => row.id === detailPurchaseId) ?? await getPurchase(context.storeId, detailPurchaseId)
    : null;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <InstantFilterForm className="flex min-w-0 flex-1 flex-wrap items-center gap-3" action={Routes.Inventory}>
          <input type="hidden" name="tab" value="purchases" />
          {/* Phones: PurchaseReceiptsView's search bar with the "+" create button. */}
          <ListPrimaryActionProvider action={{ href: Routes.PurchaseNew, label: t("mobile.purchases.create") }}>
            <ListSearchFilterBar
              search={<ListSearchInput name="q" defaultValue={params.q ?? ""} placeholder={t("purchases.searchPlaceholder")} />}
              filter={<InventoryFilterDrawer title="Bộ lọc phiếu nhập" values={params} resultCount={total} resultLabel="phiếu nhập" countEndpoint="/api/inventory/purchases/count" fields={["status", "supplier", "product", "time", "debt"]} suppliers={options.suppliers.map((item) => ({ value: item.id, label: item.name }))} />}
            />
          </ListPrimaryActionProvider>
          <Link href={Routes.PurchaseNew} className="ml-auto max-lg:hidden inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-medium text-white transition hover:brightness-110 active:scale-[0.98]"><Plus className="w-4 h-4" />{t("purchases.createNew")}</Link>
        </InstantFilterForm>
      </div>

      {rows.length === 0 && !detailPurchase ? (
        <div className="bg-surface border border-dashed border-border rounded-card p-12 text-center text-slate-400 max-lg:border-0 max-lg:py-24 max-lg:text-ios-label-secondary">
          <Truck className="w-10 h-10 mx-auto mb-3 opacity-60" />
          <p className="font-medium">{t("purchases.empty")}</p>
          <p className="text-sm mt-1">{t("purchases.emptyHint")}</p>
        </div>
      ) : (
        <>
          <PurchasesTable rows={rows} printTemplates={printTemplates} detailPurchase={detailPurchase} loadMore={{ page, pageCount, loadPage: loadPurchasesPage.bind(null, params) }} />
        </>
      )}

      <DesktopPagination>
        <Pagination page={page} pageCount={pageCount} total={total} pageSize={pageSize} unitLabel={t("purchases.unitLabel")} />
      </DesktopPagination>
    </>
  );
}
