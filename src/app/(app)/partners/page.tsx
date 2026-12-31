import { redirect } from "next/navigation";
import { Routes } from "@/lib/routes";
import { PARTNERS_PAGE_CLASS, PartnersHeader } from "./partners-header";
import { CustomersTab } from "./tabs/customers";
import { SuppliersTab } from "./tabs/suppliers";

export const dynamic = "force-dynamic";

export default async function PartnersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const tab = params.tab ?? "customers";
  if (tab === "projects") redirect(`${Routes.Services}?tab=projects`);

  return (
    <div className={PARTNERS_PAGE_CLASS}>
      <PartnersHeader tab={tab} />

      {tab === "suppliers" ? <SuppliersTab searchParams={params} /> : <CustomersTab searchParams={params} />}
    </div>
  );
}
