import { OrderDetailPending } from "@/components/order-detail-pending";

/**
 * Not the app-level page skeleton: an order modal frame, and only while an
 * order (detailOrderId) is loading. Other navigations render nothing here.
 */
export default function OrderModalLoading() {
  return <OrderDetailPending />;
}
