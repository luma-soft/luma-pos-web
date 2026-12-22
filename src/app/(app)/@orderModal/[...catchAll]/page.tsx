import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { OrderDetailDialog } from "@/components/order-detail-dialog";
import { OrderDetailUnavailable } from "@/components/order-detail-unavailable";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import { getOrder } from "@/lib/data/orders";
import { OrderDetailPanel } from "@/app/(app)/orders/[id]/order-detail-panel";
import { requireStoreContext } from "@/lib/auth/store-context";

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function OrderModalCatchAll({ searchParams }: Props) {
  const query = await searchParams;
  const orderId = typeof query.detailOrderId === "string" ? query.detailOrderId : null;
  if (!orderId) return null;

  const context = await requireStoreContext();
  const { order, failed } = await getOrder(context.storeId, orderId).then(
    (found) => ({ order: found, failed: false }),
    (error: unknown) => {
      unstable_rethrow(error);
      console.error("Order detail failed to load:", error);
      return { order: null, failed: true };
    },
  );
  if (!order) {
    // Not notFound(): from this slot it replaces the whole app with a 404 page.
    const t = await getTranslations("orders.detail");
    return (
      <OrderDetailDialog orderId={orderId} title={t("unavailable")} subtitle={null}>
        <OrderDetailUnavailable failed={failed} />
      </OrderDetailDialog>
    );
  }
  return (
    <OrderDetailDialog
      orderId={order.id}
      title={order.code}
      subtitle={<PartnerDetailLink kind="customer" partnerId={order.customerId} name={order.customerName ?? "Khách lẻ"} />}
    >
      <OrderDetailPanel order={order} compact />
    </OrderDetailDialog>
  );
}
