import { getTranslations } from "next-intl/server";
import { Pagination } from "@/components/pagination";
import { requireStoreContext } from "@/lib/auth/store-context";
import { getReportCustomers, getReportInventory, getReportInvoices, getReportProducts, getReports } from "@/lib/data/reports";
import { parsePageSize } from "@/lib/pagination";
import { isReportPeriod, resolveReportRange } from "@/lib/reports/period";
import { CustomersReport, InventoryReport, OrdersReport, OverviewReport, ProductsReport } from "./report-dashboard";
import { ReportExportButton } from "./report-export-button";
import { ReportPeriodFilter } from "./report-period-filter";
import { formatReportRange } from "./report-period-label";
import { isReportTab } from "./report-tabs";
import { REPORTS_MAIN_CLASS, ReportsHeader } from "./reports-header";

interface PageProps {
  searchParams: Promise<{
    tab?: string; period?: string; range?: string; from?: string; to?: string;
    customerId?: string; customer?: string; q?: string; source?: string;
    page?: string; size?: string;
  }>;
}

export default async function ReportsPage({ searchParams }: PageProps) {
  const context = await requireStoreContext();
  const t = await getTranslations();
  const params = await searchParams;
  const activeTab = isReportTab(params.tab) ? params.tab : "overview";
  const page = Math.max(1, Number(params.page) || 1);
  const pageSize = parsePageSize(params.size);
  const legacyPeriod = ["7", "30", "90"].includes(params.range ?? "") ? `${params.range}d` : undefined;
  const requestedPeriod = params.period ?? legacyPeriod;
  const period = isReportPeriod(requestedPeriod) ? requestedPeriod : "today";
  const dateRange = resolveReportRange(period, params.from, params.to);
  const filters = {
    customerId: typeof params.customerId === "string" ? params.customerId : undefined,
    customer: typeof params.customer === "string" ? params.customer : undefined,
    q: typeof params.q === "string" ? params.q : undefined,
    from: dateRange.from,
    to: dateRange.toExclusive,
  };
  const [data, invoices, products, reportCustomers, inventory] = await Promise.all([
    activeTab === "inventory" ? null : getReports(context.storeId, dateRange.rangeDays, filters),
    activeTab === "invoices" ? getReportInvoices(context.storeId, dateRange.rangeDays, filters, page, pageSize) : null,
    activeTab === "products" ? getReportProducts(context.storeId, dateRange.rangeDays, filters, page, pageSize) : null,
    activeTab === "customers" ? getReportCustomers(context.storeId, dateRange.rangeDays, filters, page, pageSize) : null,
    activeTab === "inventory" ? getReportInventory(context.storeId, dateRange.rangeDays, filters, page, pageSize) : null,
  ]);
  const unitLabel = (key: string) => t(`reports.unitLabels.${key}` as never);
  return (
    <div className="min-h-full bg-canvas">
      <ReportsHeader
        title={t("reports.title")}
        backLabel={t("common.back")}
        periodLabel={period === "custom" ? formatReportRange(dateRange.fromValue, dateRange.toValue) : t(`reports.period.options.${period}` as never)}
        mobileFilter={<ReportPeriodFilter period={period} from={dateRange.fromValue} to={dateRange.toValue} mobileTrigger="circle" />}
        desktopActions={<><ReportExportButton tab={activeTab} /><ReportPeriodFilter period={period} from={dateRange.fromValue} to={dateRange.toValue} /></>}
      />
      <main className={REPORTS_MAIN_CLASS}>
        {(filters.customer || filters.q || filters.customerId) && <div className="mb-4 rounded-xl border border-primary-200 bg-primary-50 px-4 py-3 text-sm font-semibold text-primary-700">{t("reports.d.filteredBy", { name: filters.customer || filters.q || filters.customerId || "" })}</div>}
        {activeTab === "overview" && data && <OverviewReport data={data} />}
        {activeTab === "invoices" && data && invoices && <><OrdersReport data={data} rows={invoices.rows} returnPeriod={{ from: dateRange.from, to: dateRange.toExclusive }} /><Pagination page={invoices.page} pageCount={invoices.pageCount} total={invoices.total} pageSize={invoices.pageSize} unitLabel={unitLabel("orders")} /></>}
        {activeTab === "products" && data && products && <><ProductsReport data={data} rows={products.rows} /><Pagination page={products.page} pageCount={products.pageCount} total={products.total} pageSize={products.pageSize} unitLabel={unitLabel("products")} /></>}
        {activeTab === "customers" && data && reportCustomers && <><CustomersReport data={data} rows={reportCustomers.rows} /><Pagination page={reportCustomers.page} pageCount={reportCustomers.pageCount} total={reportCustomers.total} pageSize={reportCustomers.pageSize} unitLabel={unitLabel("customers")} /></>}
        {activeTab === "inventory" && inventory && <><InventoryReport data={inventory} /><Pagination page={inventory.page} pageCount={inventory.pageCount} total={inventory.total} pageSize={inventory.pageSize} unitLabel={unitLabel("products")} /></>}
      </main>
    </div>
  );
}
