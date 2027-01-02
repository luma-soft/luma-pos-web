import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { getRecentMovements } from "@/lib/data/inventory";
import { requireStoreContext } from "@/lib/auth/store-context";
import { serializeMovementCreatedAt } from "@/lib/inventory/movement-serialization";
import { MobileMovementsSkeleton } from "@/components/mobile-skeletons";
import { DesktopTableSkeleton } from "@/components/table-skeleton";
import { RecentMovements } from "./stock-actions";
import { InventoryMovementsMobile } from "./movements-mobile";

/** iOS InventoryTab.movements: the latest 100 stock movements. */
export function MovementsTab() {
  const t = useTranslations();
  return (
    <Suspense fallback={<><MobileMovementsSkeleton label={t("common.loading")} /><DesktopTableSkeleton cols={5} rows={8} /></>}>
      <MovementsContent />
    </Suspense>
  );
}

async function MovementsContent() {
  const context = await requireStoreContext();
  const movements = (await getRecentMovements(context.storeId, 100)).map((movement) => ({
    ...movement,
    quantity: Number(movement.quantity),
    createdAt: serializeMovementCreatedAt(movement.createdAt),
  }));
  return (
    <>
      <InventoryMovementsMobile movements={movements} />
      <div className="max-lg:hidden">
        <RecentMovements movements={movements} />
      </div>
    </>
  );
}
