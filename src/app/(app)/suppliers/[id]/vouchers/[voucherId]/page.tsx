import { redirect } from "next/navigation";
import { supplierVoucherHref } from "@/components/partners/supplier-debt-document-link";

interface Props {
  params: Promise<{ id: string; voucherId: string }>;
}

/** Old full-page voucher links now open the voucher modal over the supplier profile. */
export default async function SupplierVoucherPage({ params }: Props) {
  const { id, voucherId } = await params;
  redirect(supplierVoucherHref(id, voucherId));
}
