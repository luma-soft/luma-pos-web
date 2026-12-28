"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FileText, PackageOpen } from "lucide-react";
import { DataTableShell, type DataTableColumn } from "@/components/data-table";
import { OrderDetailLink } from "@/components/order-detail-link";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import type { ReportInvoiceRow } from "@/lib/data/reports";
import { ReportMobileRow, reportMobileListClassName, reportMobileRowClassName } from "./report-detail-tables";
import { beginOrderOpen } from "@/components/order-detail-opening";
import { useReportFormat } from "./report-format";
import type { ReportReturnPeriod } from "./report-invoice-actions";
import { ReportInvoiceProfitModal } from "./report-invoice-profit-modal";

export function ReportInvoicesTable({ rows, returnPeriod }: { rows: ReportInvoiceRow[]; returnPeriod?: ReportReturnPeriod }) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [profitRow, setProfitRow] = useState<ReportInvoiceRow | null>(null);

  function openInvoice(row: ReportInvoiceRow) {
    const next = new URLSearchParams(searchParams.toString());
    next.set("detailOrderId", row.id);
    beginOrderOpen(`${pathname}?${next.toString()}`);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  const columns: DataTableColumn<ReportInvoiceRow>[] = [
    {
      key: "code",
      label: t("orders.cols.code"),
      required: true,
      width: "174px",
      render: (invoice) => <OrderSummaryLink row={invoice} />,
    },
    {
      key: "date",
      label: t("orders.cols.date"),
      defaultVisible: true,
      width: "142px",
      render: (invoice) => <span className="text-slate-500">{formatDate(invoice.createdAt)}</span>,
    },
    {
      key: "customer",
      label: t("orders.cols.customer"),
      defaultVisible: true,
      width: "138px",
      wrap: true,
      render: (invoice) => <PartnerDetailLink kind="customer" partnerId={invoice.customerId} name={invoice.customerName} openInCurrentTab className="whitespace-normal break-words font-medium" />,
    },
    {
      key: "status",
      label: t("orders.cols.status"),
      defaultVisible: true,
      width: "108px",
      render: (invoice) => <OrderStatus status={invoice.status} />,
    },
    {
      key: "revenue",
      label: t("reports.d.kpi.netRevenue"),
      defaultVisible: true,
      align: "right",
      width: "146px",
      cellClassName: "font-medium",
      render: (invoice) => formatCurrency(Number(invoice.total)),
    },
    {
      key: "cost",
      label: t("reports.d.kpi.cost"),
      defaultVisible: true,
      align: "right",
      width: "116px",
      render: (invoice) => formatCurrency(invoice.cost),
    },
    {
      key: "profit",
      label: t("reports.profit"),
      defaultVisible: true,
      align: "right",
      width: "126px",
      cellClassName: (invoice) => cn("font-semibold", Number(invoice.profit) >= 0 ? "text-ok" : "text-er"),
      render: (invoice) => formatCurrency(Number(invoice.profit)),
    },
    {
      key: "margin",
      label: t("reports.d.cols.margin"),
      defaultVisible: true,
      align: "right",
      width: "96px",
      render: (invoice) => `${invoice.margin.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%`,
    },
    {
      key: "refund",
      label: t("reports.d.cols.refunds"),
      defaultVisible: true,
      align: "right",
      width: "144px",
      render: (invoice) => invoice.refund > 0 ? formatCurrency(invoice.refund) : "—",
    },
  ];

  return (
    <>
      <DataTableShell
        tableId="reports.invoices"
        rows={rows}
        columns={columns}
        getRowId={(invoice) => invoice.id}
        minWidth="900px"
        minHeight={420}
        onRowClick={setProfitRow}
        rowClickMode="row"
        empty={<div className="rounded-card border border-dashed border-border p-12 text-center text-sm text-slate-400">{t("dashboard.noData")}</div>}
        renderMobileRow={({ row }) => <ReportInvoiceMobileRow row={row} onOpen={() => openInvoice(row)} />}
        mobileListClassName={reportMobileListClassName}
        mobileRowClassName={reportMobileRowClassName}
      />
      {profitRow && <ReportInvoiceProfitModal key={profitRow.id} row={profitRow} returnPeriod={returnPeriod} onClose={() => setProfitRow(null)} />}
    </>
  );
}

export function ReportInvoiceMobileRow({ row, onOpen }: { row: ReportInvoiceRow; onOpen: () => void }) {
  const status = useTranslations("reports.d.status");
  const f = useReportFormat();
  const statusLabel = row.status === "completed" ? status("completed") : row.status === "returned" ? status("returned") : row.status === "cancelled" ? status("cancelled") : status("processing");
  return (
    <ReportMobileRow
      icon={FileText}
      title={row.code}
      subtitle={<>{formatDate(row.createdAt)} · <PartnerDetailLink kind="customer" partnerId={row.customerId} name={row.customerName} openInCurrentTab className="pointer-events-auto relative z-10" /> · {statusLabel}</>}
      value={f.money(Number(row.total))}
      onOpen={onOpen}
      openLabel={row.code}
    />
  );
}

function OrderSummaryLink({ row, mobile = false }: { row: ReportInvoiceRow; mobile?: boolean }) {
  const t = useTranslations("reports.d.invoice");
  const count = row.productCount.toLocaleString(useLocale() === "en" ? "en-US" : "vi-VN");
  return (
    <OrderDetailLink
      orderId={row.id}
      ariaLabel={t("open", { code: row.code, count })}
      className={cn(
        "pointer-events-auto relative z-10 inline-flex max-w-[calc(100%+1rem)] min-w-11 flex-col items-start justify-center rounded-md px-2 -mx-2 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
        mobile ? "min-h-11" : "min-h-10",
      )}
    >
      <span className={cn("max-w-full truncate font-semibold text-primary-600 hover:underline", mobile && "font-black")}>{row.code}</span>
      <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
        <PackageOpen aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
        {t("products", { count })}
      </span>
    </OrderDetailLink>
  );
}

function OrderStatus({ status }: { status: ReportInvoiceRow["status"] }) {
  const t = useTranslations("reports.d.status");
  const label = status === "completed" ? t("completed") : status === "returned" ? t("returned") : status === "cancelled" ? t("cancelled") : t("processing");
  return <span className={cn("inline-flex rounded-md px-2 py-1 text-[10px] font-bold", status === "completed" ? "bg-emerald-50 text-emerald-700" : status === "returned" ? "bg-teal-50 text-teal-700" : status === "cancelled" ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-700")}>{label}</span>;
}
