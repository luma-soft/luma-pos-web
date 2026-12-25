import { getManagerServiceCustomerRequests } from "@/lib/data/service-customer-requests";
import { CustomerRequestsManager } from "../../services/customer-requests-manager";

/** Requests this project's customer sent through a shared link. */
export async function ProjectCustomerRequests({
  projectId,
  jobs,
}: {
  projectId: string;
  jobs: { id: string; code: string; title: string }[];
}) {
  const result = await getManagerServiceCustomerRequests(projectId);
  if (!result.allowed) return null;
  return (
    <CustomerRequestsManager
      rows={result.rows}
      jobs={jobs.map((job) => ({ id: job.id, projectId, code: job.code, title: job.title }))}
      linkProjectId={projectId}
    />
  );
}
