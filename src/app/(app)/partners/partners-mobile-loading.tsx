"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { FilterTriggerButton, ListSearchFilterBar, ListSearchInput } from "@/components/list-search-filter";
import { MobileBottomSearchBar } from "@/components/mobile-bottom-bar";
import { MobileListTotalsCard } from "@/components/partners/mobile-list-totals-card";
import { cn } from "@/lib/utils";
import { PARTNERS_PAGE_CLASS, PartnersMobileTopBar } from "./partners-header";

const fill = "rounded bg-black/[0.08] dark:bg-white/[0.08]";

function amount(width: number) {
  return <span className={cn("inline-block h-3 align-middle", fill)} style={{ width }} />;
}

/** CustomerMobileRow / SupplierMobileRow (or the shorter WalkInMobileRow) in outline, with the same inset separator. */
function RowSkeleton({ width, supplier, walkIn }: { width: number; supplier: boolean; walkIn: boolean }) {
  return (
    <div
      className="flex items-center gap-3 border-0 bg-[linear-gradient(var(--color-border),var(--color-border))] bg-[length:calc(100%-70px)_1px] bg-right-bottom bg-no-repeat px-ios-inset py-2"
      aria-hidden="true"
    >
      <span className={cn("size-[42px] shrink-0", fill, supplier ? "rounded-[12px]" : "rounded-[14px]")} />
      <span className="min-w-0 flex-1">
        <span className="flex h-[22px] items-center"><span className={cn("h-[15px]", fill)} style={{ width }} /></span>
        <span className="mt-1 flex h-4 items-center"><span className={cn("h-[11px] w-24", fill)} /></span>
      </span>
      <span className={cn("flex shrink-0 items-center", !walkIn && "min-h-[47px]")}><span className={cn("h-[14px] w-12", fill)} /></span>
    </div>
  );
}

/**
 * Customers / Suppliers on phones while the list loads: the page's own title,
 * totals card and bottom search bar with the amounts and rows left open, so
 * nothing moves when the data arrives.
 */
export function PartnersMobileLoading() {
  const t = useTranslations();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "suppliers" ? "suppliers" : "customers";
  const owing = Boolean(searchParams.get("owing"));
  const supplier = tab === "suppliers";
  return (
    <div role="status" aria-label={t("common.loading")} aria-busy="true" className={cn(PARTNERS_PAGE_CLASS, "lg:hidden")}>
      <PartnersMobileTopBar tab={tab} />
      {owing && !supplier && (
        // Opened from the Overview's receivables: the active-filter row.
        <div className="px-1 py-2 text-[12px] font-medium text-ios-accent">{t("mobile.customers.filtersActive", { count: 1 })}</div>
      )}
      <MobileListTotalsCard
        large={supplier}
        metrics={supplier ? [
          { id: "purchase", title: t("mobile.suppliers.totalPurchase"), value: amount(112) },
          { id: "debt", title: t("mobile.suppliers.totalDebt"), value: amount(96) },
        ] : [
          { id: "debt", title: t("mobile.customers.totalDebt"), value: amount(72) },
          { id: "gross", title: t("mobile.customers.totalGrossSales"), value: amount(84) },
          { id: "net", title: t("mobile.customers.totalNetSales"), value: amount(84) },
        ]}
      />
      {/* mt-2: the list shell's empty toolbar row. */}
      <div className="-mx-ios-inset mt-2">
        {[92, 148, 120, 164, 108, 140, 124, 156, 100, 132].map((width, index) => <RowSkeleton key={index} width={width} supplier={supplier} walkIn={index === 0 && !supplier && !owing} />)}
      </div>
      <MobileBottomSearchBar>
        <div inert>
          <ListSearchFilterBar
            search={<ListSearchInput readOnly placeholder={supplier ? t("mobile.suppliers.searchPrompt") : t("customers.searchPlaceholder")} />}
            filter={<FilterTriggerButton label={t("suppliers.filter.button")} active={owing} hideLabelOnSmallScreens />}
            mobileAction={{ label: supplier ? t("mobile.suppliers.add") : t("mobile.customers.add"), onClick: () => {} }}
          />
        </div>
      </MobileBottomSearchBar>
    </div>
  );
}
