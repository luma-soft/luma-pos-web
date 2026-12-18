"use client";
import { QuickEditDate, QuickEditNoteButton } from "@/components/document-quick-edit";

import { productLineDisplayName } from "@/lib/products/variant-presentation";

import { useLocale, useTranslations } from "next-intl";
import { catalogText } from "@/lib/i18n/catalog-text";
import { useState, type ReactNode } from "react";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { InternalUseMobileRow, MobileInternalUseDetail } from "./internal-use-mobile";
import { LayoutList } from "lucide-react";
import { DataTableShell, type DataTableColumn } from "@/components/data-table";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import type { getInternalUseIssues } from "@/lib/data/internal-use";
import { internalUseReasonLabel } from "@/lib/inventory/internal-use-reason";

import { InventoryDocumentActions } from "./inventory-document-actions";
import { InternalUseEditHistory } from "./internal-use-edit-history";

type InternalUseRow = Awaited<ReturnType<typeof getInternalUseIssues>>[number];

export function InternalUseTable({ rows, capabilities }: { rows: InternalUseRow[]; capabilities?: { canEdit: boolean; canDelete: boolean; canApprovePending?: boolean } }) {
  const t = useTranslations();
  const locale = useLocale();
  const phone = usePhoneLayout();
  const [openId, setOpenId] = useState<string | null>(null);
  const openRow = phone ? rows.find((row) => row.id === openId) ?? null : null;
  const columns: DataTableColumn<InternalUseRow>[] = [
    {
      key: "code",
      label: catalogText(locale, "inventory.internalUse.table.code"),
      required: true,
      width: "150px",
      render: (row) => <span className="font-mono font-semibold text-primary-600">{row.code}</span>,
    },
    {
      key: "reason",
      label: catalogText(locale, "inventory.internalUse.table.reason"),
      defaultVisible: true,
      render: (row) => <span className="text-slate-700 dark:text-slate-200">{internalUseReasonLabel(row.reason, locale)}</span>,
    },
    {
      key: "cost",
      label: catalogText(locale, "inventory.internalUse.table.cost"),
      defaultVisible: true,
      align: "right",
      cellClassName: "font-mono font-bold text-warn",
      render: (row) => formatCurrency(row.totalCost),
    },
    {
      key: "date",
      label: catalogText(locale, "inventory.internalUse.table.date"),
      defaultVisible: true,
      width: "180px",
      render: (row) => <span className="text-slate-500">{formatDate(row.createdAt)}</span>,
    },
    {
      key: "note",
      label: t("internalUse.note"),
      defaultVisible: true,
      render: (row) => <span className="text-slate-500">{row.note ?? "—"}</span>,
    },
    {
      key: "status",
      label: catalogText(locale, "inventory.internalUse.table.status"),
      defaultVisible: true,
      width: "130px",
      render: (row) => <StatusBadge status={row.status} />,
    },
  ];

  return (
    <section>
      <DataTableShell
        tableId="inventory.internal-use"
        rows={rows}
        columns={columns}
        getRowId={(row) => row.id}
        minWidth="1120px"
        empty={(
          <div className="rounded-card border border-dashed border-border bg-surface px-4 py-14 text-center text-slate-400 max-lg:border-0 max-lg:py-24 max-lg:text-ios-label-secondary">
            <LayoutList className="mx-auto mb-3 h-10 w-10 opacity-60" />
            <p className="font-medium">{t("internalUse.empty")}</p>
          </div>
        )}
        rowClassName={(row) => cn(row.status === "pending" && "bg-warn-soft/25")}
        mobileListClassName="max-lg:-mx-4 max-lg:space-y-0 max-lg:bg-surface"
        mobileRowClassName="max-lg:rounded-none max-lg:border-0 max-lg:bg-[linear-gradient(var(--color-border),var(--color-border))] max-lg:bg-[length:calc(100%-16px)_1px] max-lg:bg-right-bottom max-lg:bg-no-repeat"
        // Phones push InternalUseDetailView instead of expanding the row.
        renderMobileRow={({ row }) => <InternalUseMobileRow row={row} onOpen={() => setOpenId(row.id)} />}
        clientSideDetailNavigation
        renderDetail={(row) => <ExpandedIssue row={row} />}
        detailSize="full"
        detailFooter={(row) => <InventoryDocumentActions kind="internal-use" id={row.id} code={row.code} status={row.status} capabilities={capabilities} inFooter />}
      />
      {openRow && <MobileInternalUseDetail row={openRow} capabilities={capabilities} onBack={() => setOpenId(null)} />}
    </section>
  );
}

function ExpandedIssue({ row }: { row: InternalUseRow }) {
  const t = useTranslations();
  const locale = useLocale();
  const totalQty = row.items.reduce((sum, item) => sum + Number(item.quantity), 0);

  return (
    <div className="bg-surface px-4 py-4">
      <div className="mb-4 grid min-w-0 gap-4 rounded-lg border border-border-soft bg-canvas p-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
        <Info label={catalogText(locale, "inventory.internalUse.table.createdBy")} value={row.createdByName ?? "—"} />
        <Info label={catalogText(locale, "inventory.internalUse.table.reason")} value={internalUseReasonLabel(row.reason, locale)} />
        <Info label={catalogText(locale, "inventory.internalUse.table.recipient")} value={row.department ?? "—"} />
        <Info label={catalogText(locale, "inventory.internalUse.table.date")} value={<QuickEditDate kind="internal_use" id={row.id} value={row.createdAt} className="-my-1.5" />} />
        <Info label={catalogText(locale, "inventory.internalUse.table.status")} value={<StatusBadge status={row.status} />} />
        <Info label={catalogText(locale, "inventory.internalUse.table.totalQuantity")} value={formatNumber(totalQty)} />
        <Info label={catalogText(locale, "inventory.internalUse.table.totalValue")} value={formatCurrency(row.totalCost)} />
        <Info
          label={t("internalUse.note")}
          value={(
            <span className="flex items-start gap-1">
              <span className="min-w-0 whitespace-pre-wrap">{row.note ?? catalogText(locale, "inventory.internalUse.table.noNote")}</span>
              <QuickEditNoteButton kind="internal_use" id={row.id} note={row.note} className="-my-1.5" />
            </span>
          )}
        />
      </div>

      <div className="overflow-hidden rounded-card border border-border">
        <div className="divide-y divide-border-soft lg:hidden" data-mobile-audit="inventory-internal-use-items">
          {row.items.map((item) => (
            <article key={item.id} className="space-y-2 p-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="break-words font-semibold">{productLineDisplayName(item)}</div>
                  <div className="mt-0.5 font-mono text-xs text-primary-600">{item.sku ?? "—"}</div>
                </div>
                <div className="shrink-0 font-bold tabular-nums">{formatCurrency(item.total)}</div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
                <span>{formatNumber(item.quantity)} {item.unitName}</span>
                <span className="text-right">{formatCurrency(item.unitCost)} / {item.unitName}</span>
              </div>
            </article>
          ))}
        </div>
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[760px] table-fixed text-sm">
          <colgroup>
            <col className="w-34" />
            <col />
            <col className="w-24" />
            <col className="w-28" />
            <col className="w-34" />
            <col className="w-34" />
          </colgroup>
          <thead>
            <tr className="bg-canvas text-left text-xs font-semibold text-slate-600 dark:text-slate-300">
              <th className="px-3 py-3">{catalogText(locale, "inventory.internalUse.table.itemSku")}</th>
              <th className="px-3 py-3">{catalogText(locale, "inventory.internalUse.table.itemProduct")}</th>
              <th className="px-3 py-3">{catalogText(locale, "inventory.internalUse.table.itemUnit")}</th>
              <th className="px-3 py-3 text-right">{catalogText(locale, "inventory.internalUse.table.itemQty")}</th>
              <th className="px-3 py-3 text-right">{t("internalUse.unitCost")}</th>
              <th className="px-3 py-3 text-right">{t("internalUse.lineTotal")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {row.items.map((item) => (
              <tr key={item.id} className="hover:bg-surface-2/70">
                <td className="px-3 py-3 font-mono font-semibold text-primary-600">{item.sku ?? "—"}</td>
                <td className="break-words px-3 py-3 font-medium">{productLineDisplayName(item)}</td>
                <td className="px-3 py-3">{item.unitName}</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums">{formatNumber(item.quantity)}</td>
                <td className="px-3 py-3 text-right font-mono tabular-nums">{formatCurrency(item.unitCost)}</td>
                <td className="px-3 py-3 text-right font-mono font-bold tabular-nums">{formatCurrency(item.total)}</td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </div>
      <InternalUseEditHistory row={row} className="mt-4" />
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const t = useTranslations();
  const normalized = status === "draft" ? "draft" : status === "pending" ? "pending" : "approved";
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium", normalized !== "approved" ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok")}>
      {t(`internalUse.status.${normalized}`)}
    </span>
  );
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="text-xs text-slate-500">{label}</div>
      <div className="break-words text-sm font-medium tabular-nums">{value}</div>
    </div>
  );
}
