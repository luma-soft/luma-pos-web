import { useTranslations } from "next-intl";
import { Text } from "@/components/ui/text";
import { InventoryNavigation } from "./inventory-navigation";

/** Page padding the sticky header bleeds over; phones use the native plain list: white page, full-bleed rows. */
export const INVENTORY_PAGE_CLASS = "p-4 sm:p-6 max-lg:min-h-full max-lg:bg-surface";

/** Inventory header, shared by the page and the offline shell. */
export function InventoryHeader({ activeTab }: { activeTab: string }) {
  const t = useTranslations();
  return (
    <div className="sticky top-0 z-20 -mx-4 -mt-4 mb-4 border-b border-border bg-surface sm:-mx-6 sm:-mt-6 lg:mb-5">
      <div className="hidden items-center gap-3 px-4 sm:px-6 lg:flex lg:min-h-13 lg:pt-2.5">
        <div className="min-w-0 flex-1">
          <Text as="h1" weight="bold" className="text-xl tracking-[-0.01em] lg:text-[17px]" text={t("nav.groups.inventory")} />
        </div>
      </div>
      <div className="overflow-x-auto px-4 [scrollbar-width:none] sm:px-6 lg:pb-2 [&::-webkit-scrollbar]:hidden"><InventoryNavigation activeTab={activeTab} /></div>
    </div>
  );
}
