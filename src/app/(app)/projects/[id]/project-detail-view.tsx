import { PartnerDetailLink } from "@/components/partner-detail-link";
import { getTranslations } from "next-intl/server";
import { Routes } from "@/lib/routes";
import { MobileDetailHeader } from "@/components/mobile-detail-header";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { ProjectDetail } from "@/lib/data/projects";
import type { getServiceFormOptions } from "@/lib/data/services";
import { ProjectEdit } from "../project-widgets";
import { ProjectDeleteButton } from "./project-delete-button";
import { RelatedOrders } from "./project-service-sections";
import { ProjectSimpleExperience } from "./project-simple-experience";

type ServiceOptions = Awaited<ReturnType<typeof getServiceFormOptions>> | null;
type Translator = Awaited<ReturnType<typeof getTranslations>>;

type ProjectDetailViewProps = {
  detail: ProjectDetail;
  serviceOptions: ServiceOptions;
  presentation: "page" | "modal";
  offlineScopeId?: string;
  storeId?: string;
  serviceFieldRelayEnabled?: boolean;
  canEditFieldService?: boolean;
  canDelete?: boolean;
};

export async function ProjectDetailView({
  detail,
  serviceOptions,
  presentation,
  offlineScopeId,
  storeId,
  serviceFieldRelayEnabled = false,
  canEditFieldService = false,
  canDelete = false,
}: ProjectDetailViewProps) {
  const t = await getTranslations();

  return (
    <div className={presentation === "modal" ? "w-full" : "w-full p-4 sm:p-6"}>
      {presentation === "page" && (
        <ProjectDetailHeader
          project={detail.project}
          serviceOptions={serviceOptions}
          t={t}
          canDelete={canDelete}
        />
      )}
      {presentation === "modal" && (
        <div className="flex justify-end px-4 py-4 sm:px-6 max-lg:hidden">
          <ProjectDetailActions
            project={detail.project}
            serviceOptions={serviceOptions}
            t={t}
            canDelete={canDelete}
          />
        </div>
      )}
      {detail.project.serviceType && serviceOptions ? (
        <ProjectSimpleExperience
          detail={detail}
          serviceOptions={serviceOptions}
          canManage={canDelete}
          offlineScopeId={offlineScopeId}
          storeId={storeId}
          serviceFieldRelayEnabled={serviceFieldRelayEnabled}
          canEditFieldService={canEditFieldService}
        />
      ) : (
        <ProjectDetailBody detail={detail} t={t} />
      )}
    </div>
  );
}

function ProjectDetailHeader({
  project,
  serviceOptions,
  t,
  canDelete,
}: {
  project: ProjectDetail["project"];
  serviceOptions: ServiceOptions;
  t: Translator;
  canDelete?: boolean;
}) {
  return (
    <MobileDetailHeader
      backHref={`${Routes.Services}?tab=projects`}
      returnToPrevious
      backLabel={t("common.back")}
      title={project.name}
      subtitle={<PartnerDetailLink kind="customer" partnerId={project.customerId} name={project.customerName ?? t("projects.noCustomer")} />}
      stackActionsOnMobile
      actions={
        <ProjectDetailActions
          project={project}
          serviceOptions={serviceOptions}
          t={t}
          canDelete={canDelete}
        />
      }
    />
  );
}

export function ProjectDetailActions({
  project,
  serviceOptions,
  t,
  canDelete = false,
}: {
  project: ProjectDetail["project"];
  serviceOptions: ServiceOptions;
  t: Translator;
  canDelete?: boolean;
}) {
  return (
    <div
      data-project-detail-actions="true"
      className="flex flex-wrap items-center justify-end gap-2"
    >
      {serviceOptions && canDelete && (
        <ProjectEdit
          project={project}
          customers={serviceOptions.customerOptions}
          triggerVariant="icon"
        />
      )}
      {canDelete && (
        <ProjectDeleteButton
          projectId={project.id}
          projectName={project.name}
        />
      )}
    </div>
  );
}

function ProjectDetailBody({ detail, t }: { detail: ProjectDetail; t: Translator }) {
  const { project, orders } = detail;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4 mb-5">
        <Metric label={t("projects.cols.orders")} value={String(project.orderCount)} />
        <Metric label={t("projects.cols.value")} value={formatCurrency(Number(project.totalValue))} />
        <Metric label={t("orders.cols.remaining")} value={formatCurrency(Number(project.remaining))} danger={Number(project.remaining) > 0} />
        <Metric label={t("orders.cols.status")} value={t(`projects.status.${project.status}` as never)} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        <div className="bg-surface border border-border rounded-card p-4 text-sm space-y-3">
          <Info label={t("projects.cols.name")} value={project.name} />
          <Info label={t("orders.cols.customer")} value={<PartnerDetailLink kind="customer" partnerId={project.customerId} name={project.customerName ?? "—"} />} />
          <Info label={t("customers.fields.address")} value={project.address ?? "—"} />
          <Info label={t("customers.fields.note")} value={project.note ?? "—"} />
          <Info label={t("orders.cols.date")} value={formatDate(project.createdAt)} />
        </div>

        <div className="min-w-0 bg-surface border border-border rounded-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border font-semibold text-sm">{t("projects.relatedOrders")}</div>
          {orders.length === 0 ? (
            <p className="px-4 py-8 text-sm text-slate-400 text-center">{t("orders.empty")}</p>
          ) : (
            <RelatedOrders orders={orders} t={t} />
          )}
        </div>
      </div>
    </>
  );
}

function Metric({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
  return (
    <div className="bg-surface border border-border rounded-card p-4">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-xl font-bold tabular-nums ${danger ? "text-er" : ""}`}>{value}</div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border-soft pb-2 last:border-b-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}

