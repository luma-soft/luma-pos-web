import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { GroupTabs } from "@/components/group-tabs";
import { HistoryBackLink } from "@/components/history-back-link";
import { MobileTopBar } from "@/components/mobile-ui";
import { Text } from "@/components/ui/text";
import { Routes } from "@/lib/routes";

const TABS = [
  { tab: "customers", labelKey: "nav.customers" },
  { tab: "suppliers", labelKey: "nav.suppliers" },
];

/** Page padding the header bleeds over. */
export const PARTNERS_PAGE_CLASS = "p-4 sm:p-6 max-lg:min-h-full max-lg:bg-surface max-lg:pt-0";

/** Customers / Suppliers header, shared by the page and the offline shell. */
export function PartnersHeader({ tab }: { tab: string }) {
  const t = useTranslations();
  return (
    <>
      {/* Phones: pushed from "Thêm" like CustomersView/SuppliersView — back button and large title. */}
      <MobileTopBar
        className="-mx-4 bg-surface pb-[3px]"
        leading={(
          <HistoryBackLink
            fallbackHref={Routes.More}
            aria-label={t("common.back")}
            data-button-radius="pill"
            className="grid size-11 shrink-0 place-items-center rounded-full border border-black/[0.06] bg-surface/90 text-ios-label shadow-[0_2px_10px_rgb(0_0_0/0.08)] dark:border-white/10"
          >
            <ChevronLeft className="size-6" strokeWidth={2.4} aria-hidden="true" />
          </HistoryBackLink>
        )}
        title={tab === "suppliers" ? t("mobile.suppliers.title") : t("mobile.customers.title")}
      />
      <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 -mt-4 sm:-mt-6 mb-5 bg-surface border-b border-border max-lg:hidden">
        <div className="min-h-13 px-4 sm:px-6 pt-2.5 flex items-center">
          <Text as="h1" weight="bold" className="text-[17px]" text={t("nav.groups.partners")} />
        </div>
        <div className="px-4 sm:px-6 pb-1.5"><GroupTabs base={Routes.Partners} items={TABS} activeTab={tab} edgeToEdge={false} mobileSegmented /></div>
      </div>
    </>
  );
}
