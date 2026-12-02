import type { ReactNode } from "react";
import { Routes } from "@/lib/routes";

export type SupplierDebtDocument = {
  id: string;
  kind: "purchase" | "return" | "payment" | "payment_cancellation" | "adjustment";
  code: string;
  purchaseOrderId: string | null;
  receiptId?: string | null;
  entryId?: string | null;
};

/** Full-page URL of the document behind a supplier payables ledger row. */
export function supplierDebtDocumentHref(row: SupplierDebtDocument, supplierId: string): string | null {
  switch (row.kind) {
    case "purchase":
      return row.purchaseOrderId ? Routes.purchaseDetail(row.purchaseOrderId) : null;
    case "return": {
      const params = new URLSearchParams({ tab: "purchase-returns", q: row.code, expanded: row.id });
      return `/inventory?${params.toString()}`;
    }
    case "payment":
    case "payment_cancellation":
      // Payments recorded at import time have no voucher of their own.
      if (!row.receiptId) return row.purchaseOrderId ? Routes.purchaseDetail(row.purchaseOrderId) : null;
      return supplierVoucherHref(supplierId, row.receiptId);
    case "adjustment":
      return supplierVoucherHref(supplierId, row.entryId ?? row.id);
  }
}

/** Opens the supplier profile with the voucher modal on top. */
export function supplierVoucherHref(supplierId: string, voucherId: string) {
  return `${Routes.supplierDetail(supplierId)}&detailVoucherId=${encodeURIComponent(voucherId)}`;
}

/** Opens a supplier payables document in a new browser tab. */
export function SupplierDebtDocumentLink({
  row,
  supplierId,
  className,
  children,
}: {
  row: SupplierDebtDocument;
  supplierId: string;
  className?: string;
  children: ReactNode;
}) {
  const href = supplierDebtDocumentHref(row, supplierId);
  if (!href) return <span className={className}>{children}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
