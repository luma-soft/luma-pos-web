import { getTranslations } from "next-intl/server";
import { requireStoreRole } from "@/lib/auth/store-context";
import { cashbookSheet } from "@/lib/cashbook-sheet";
import { getCashbookExport } from "@/lib/data/cashbook";
import { workbookResponse } from "@/lib/xlsx/workbook";
import { cashbookPeriodDates, cashbookQuery } from "../tabs/cashbook-query";

/** The vouchers the cashbook page lists, with the same filters, as an Excel file. */
export async function GET(request: Request) {
  const context = await requireStoreRole(["owner", "manager"]);
  const t = await getTranslations();
  const { filters, from, to, timePreset } = cashbookQuery(Object.fromEntries(new URL(request.url).searchParams));
  const data = await getCashbookExport(context.storeId, filters);
  const fundName = (fund: string | undefined) => t(fund === "cash" ? "cashbook.fundCash" : fund === "bank" ? "cashbook.fundBank" : "cashbook.fundAll");
  const sheet = cashbookSheet(data, {
    title: t("cashbook.title"),
    scope: fundName(filters.fund),
    periodText: cashbookPeriodDates({ from, to }) ?? t(`customerProfit.periods.${timePreset}`),
    period: { opening: t("cashbook.period.opening"), in: t("cashbook.period.in"), out: t("cashbook.period.out"), closing: t("cashbook.period.closing") },
    columns: [
      t("cashbook.cols.code"), t("cashbook.timeLabel"), t("cashbook.categoryLabel"), t("cashbook.counterparty"), t("cashbook.cols.note"),
      t("cashbook.cols.fund"), t("cashbook.typeTabs.in"), t("cashbook.typeTabs.out"), t("cashbook.createdBy"), t("financialVoucherCancellation.statusLabel"),
    ],
    truncated: t("cashbook.exportTruncated", { count: data.rows.length }),
    category: (category) => t(`cashbook.categories.${category}` as never),
    counterparty: (row) => row.counterparty ?? (row.category === "sale" || row.category === "refund" ? t("orders.walkIn") : null),
    fund: (row) => (row.fund === "bank" && row.bankAccountNumber ? `${row.bankCode} · ${row.bankAccountNumber}` : fundName(row.fund)),
    status: (row) => t(row.status === "cancelled" ? "financialVoucherCancellation.cancelled" : "financialVoucherCancellation.confirmed"),
  });
  return workbookResponse([sheet], `so-quy-${from && to ? `${from}-${to}` : "tat-ca"}.xlsx`);
}
