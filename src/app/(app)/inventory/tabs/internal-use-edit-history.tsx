"use client";

import { useLocale, useTranslations } from "next-intl";
import { DocumentEditHistory } from "@/components/edit-history/document-edit-history";
import { internalUseReasonLabel } from "@/lib/inventory/internal-use-reason";

type Issue = { id: string; status: string; totalCost: string | number; note: string | null; reason: string | null; department: string | null };

/** Edit history of an internal-use issue, with its status and reason labels. */
export function InternalUseEditHistory({ row, variant, className }: { row: Issue; variant?: "desktop" | "mobile"; className?: string }) {
  const t = useTranslations("internalUse.status");
  const locale = useLocale();
  return (
    <DocumentEditHistory
      kind="internal_use"
      id={row.id}
      version={[row.status, row.totalCost, row.note, row.reason, row.department].join("|")}
      variant={variant}
      className={className}
      formatField={(field, value) => {
        if (field === "status" && typeof value === "string" && t.has(value)) return t(value as never);
        if (field === "reason" && typeof value === "string") return internalUseReasonLabel(value, locale);
        return undefined;
      }}
    />
  );
}
