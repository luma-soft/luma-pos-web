import { SupplierVoucherDetail } from "./supplier-voucher-detail";

interface Props {
  params: Promise<{ id: string; voucherId: string }>;
}

export default async function SupplierVoucherPage({ params }: Props) {
  const { id, voucherId } = await params;
  return <SupplierVoucherDetail supplierId={id} voucherId={voucherId} />;
}
