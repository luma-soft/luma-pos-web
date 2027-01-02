import { useTranslations } from "next-intl";
import { GroupTabs } from "@/components/group-tabs";
import { MobileBackButton } from "@/components/mobile-back-button";
import { MobileTopBar } from "@/components/mobile-ui";
import { Text } from "@/components/ui/text";
import { Routes } from "@/lib/routes";

const TABS = [
  { tab: "customers", labelKey: "nav.customers" },
  { tab: "suppliers", labelKey: "nav.suppliers" },
];

/** Page padding the header bleeds over. */
export const PARTNERS_PAGE_CLASS = "p-4 sm:p-6 max-lg:min-h-full max-lg:bg-surface max-lg:pt-0";

/** Phones: pushed from "Thêm" like CustomersView/SuppliersView — back button and large title. */
export function PartnersMobileTopBar({ tab }: { tab: string }) {
  const t = useTranslations();
  return (
    <MobileTopBar
      className="-mx-4 bg-surface pb-[3px]"
      leading={<MobileBackButton fallbackHref={Routes.More} />}
      title={tab === "suppliers" ? t("mobile.suppliers.title") : t("mobile.customers.title")}
    />
  );
}

/** Customers / Suppliers header, shared by the page and the offline shell. */
export function PartnersHeader({ tab }: { tab: string }) {
  const t = useTranslations();
  return (
    <>
      <PartnersMobileTopBar tab={tab} />
      <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 -mt-4 sm:-mt-6 mb-5 bg-surface border-b border-border max-lg:hidden">
        <div className="min-h-13 px-4 sm:px-6 pt-2.5 flex items-center">
          <Text as="h1" weight="bold" className="text-[17px]" text={t("nav.groups.partners")} />
        </div>
        <div className="px-4 sm:px-6 pb-1.5"><GroupTabs base={Routes.Partners} items={TABS} activeTab={tab} edgeToEdge={false} mobileSegmented /></div>
      </div>
    </>
  );
}
