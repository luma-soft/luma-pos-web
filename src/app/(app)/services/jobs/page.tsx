import { getFieldServiceJobs } from "@/lib/data/service-field";
import { requireStoreContext } from "@/lib/auth/store-context";
import { requirePageFeature } from "@/lib/tenancy/page-feature";
import { ServiceJobsView } from "./service-jobs-view";

export const dynamic = "force-dynamic";

/** NativeServiceJobsView: today / 7-day field schedule with one card per work order. */
export default async function ServiceJobsPage({ searchParams }: { searchParams: Promise<{ scope?: string }> }) {
  await requirePageFeature("field_services");
  const [params, context] = await Promise.all([searchParams, requireStoreContext()]);
  const scope = params.scope === "week" ? "week" : "today";
  const jobs = await getFieldServiceJobs({ actor: { userId: context.userId, role: context.role, storeId: context.storeId }, scope });
  return <ServiceJobsView jobs={jobs} scope={scope} />;
}
