import { useTranslations } from "next-intl";
import type { OrderEditEntry } from "@/lib/data/orders";
import { EditHistoryList } from "@/components/edit-history/edit-history-list";

/** Every saved edit of the order, newest first: who, when, and what changed. */
export function OrderEditHistory({ entries, variant = "desktop" }: { entries: OrderEditEntry[]; variant?: "desktop" | "mobile" }) {
  const t = useTranslations("orders.paymentStatus");
  return (
    <EditHistoryList
      entries={entries}
      variant={variant}
      formatField={(field, value) => field === "paymentStatus" && typeof value === "string" && t.has(value) ? t(value as never) : undefined}
    />
  );
}
