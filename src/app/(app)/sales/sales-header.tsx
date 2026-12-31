import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { GroupTabs, type GroupTab } from "@/components/group-tabs";
import { Text } from "@/components/ui/text";
import { Routes } from "@/lib/routes";

export const SALES_TABS: readonly GroupTab[] = [
  { tab: "orders", labelKey: "mobile.invoices.tabSales" },
  { tab: "returns", labelKey: "nav.returns" },
  { tab: "quotes", labelKey: "nav.quotes" },
  { tab: "bookings", labelKey: "nav.bookings" },
];

/** Page padding the sticky header bleeds over; phones use the native plain list: white page, full-bleed rows. */
export const SALES_PAGE_CLASS = "p-4 sm:p-6 max-lg:min-h-full max-lg:bg-surface";

/** Sales header, shared by the page and the offline shell. */
export function SalesHeader({ tabs = SALES_TABS, action }: { tabs?: readonly GroupTab[]; action?: ReactNode }) {
  const t = useTranslations();
  return (
    <div className="sticky top-0 z-20 -mx-4 -mt-4 mb-4 border-b border-border bg-surface sm:-mx-6 sm:-mt-6 lg:mb-5">
      <div className="hidden items-center px-4 sm:px-6 lg:flex lg:min-h-[52px] lg:pt-2.5">
        <div className="min-w-0">
          <Text as="h1" weight="bold" className="text-xl tracking-[-0.01em] lg:text-[17px]" text={t("nav.groups.sales")} />
        </div>
      </div>
      <div className="flex items-center gap-3 px-4 sm:px-6 lg:pb-1.5">
        <div className="min-w-0 flex-1">
          <GroupTabs base={Routes.Sales} items={tabs} edgeToEdge={false} nativeMobileStyle />
        </div>
        {action}
      </div>
    </div>
  );
}
