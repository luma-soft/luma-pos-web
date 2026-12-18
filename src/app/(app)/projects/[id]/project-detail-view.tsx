import Link from "next/link";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import { getTranslations } from "next-intl/server";
import { Routes } from "@/lib/routes";
import { MobileDetailHeader } from "@/components/mobile-detail-header";
import { OrderDetailLink } from "@/components/order-detail-link";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { ProjectDetail } from "@/lib/data/projects";
import type { getServiceFormOptions } from "@/lib/data/services";
import { Section } from "@/components/ui/section";
import { Text } from "@/components/ui/text";
import { OrderStatusBadge, PaymentStatusBadge } from "../../orders/status-badges";
import {
  InstalledAssetQuickCreate,
  ServiceChecklistEditor,
  ServiceJobEdit,
  ServiceJobQuickCreate,
  ServiceJobStatusAction,
  ServiceMaterialEditor,
  ServiceMaterialStockSync,
  ServiceMaterialReservation,
  ServiceCostEditor,
  ServiceHandoverEditor,
  ServiceMaintenanceEditor,
  WarrantyClaimQuickCreate,
  WarrantyClaimStatusAction,
} from "../../services/service-widgets";
import { ProjectEdit } from "../project-widgets";
import { ProjectServiceTab, ProjectServiceTabs } from "./project-service-tabs";
import { MobileRecordCard, MobileRecordField } from "@/components/mobile-ui";
import { DirectPrintButton } from "@/components/print/direct-print-button";
import { ProjectDeleteButton } from "./project-delete-button";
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
        <ProjectDetailBody
          detail={detail}
          serviceOptions={serviceOptions}
          t={t}
          offlineScopeId={offlineScopeId}
          storeId={storeId}
          serviceFieldRelayEnabled={serviceFieldRelayEnabled}
          canManage={canDelete}
          canEditFieldService={canEditFieldService}
        />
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

function ProjectDetailBody({
  detail,
  serviceOptions,
  t,
  offlineScopeId,
  storeId,
  serviceFieldRelayEnabled,
  canManage,
  canEditFieldService,
}: {
  detail: ProjectDetail;
  serviceOptions: ServiceOptions;
  t: Translator;
  offlineScopeId?: string;
  storeId?: string;
  serviceFieldRelayEnabled: boolean;
  canManage: boolean;
  canEditFieldService: boolean;
}) {
  const { project, orders, jobs, assets, claims, materials, statusLogs, costEntries, profitability, plannedMaterialCost, handoverDocuments, maintenancePlans } = detail;
  const timeline = [
    { id: `project-${project.id}`, at: project.createdAt, label: t("services.timeline.projectCreated"), detail: project.name },
    ...jobs.map((job) => ({ id: `job-${job.id}`, at: job.createdAt, label: t("services.timeline.jobCreated", { name: job.title }), detail: job.code })),
    ...assets.map((asset) => ({ id: `asset-${asset.id}`, at: asset.installedAt ?? asset.createdAt, label: t("services.timeline.assetInstalled", { name: asset.name }), detail: [asset.serialNumber, asset.locationLabel].filter(Boolean).join(" · ") })),
    ...maintenancePlans.map((plan) => ({ id: `maintenance-${plan.id}`, at: plan.createdAt, label: t("services.timeline.maintenanceCreated", { name: plan.title }), detail: plan.nextDueOn })),
    ...claims.map((claim) => ({ id: `claim-${claim.id}`, at: claim.reportedAt ?? claim.createdAt, label: t("services.timeline.warrantyReported", { name: claim.title }), detail: claim.code })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const projectOverviewDetails = project.serviceType ? <ProjectOverviewDetails project={project} orders={orders} t={t} /> : null;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4 mb-5">
        {project.serviceType ? (
          <>
            <Metric label={t("services.tabs.jobs")} value={String(jobs.length)} />
            <Metric label={t("services.fields.progress")} value={`${project.progressPercent}%`} />
            <Metric label={t("services.fields.assets")} value={String(assets.length)} />
            <Metric label={t("services.tabs.warranty")} value={String(claims.filter((claim) => claim.status !== "closed" && claim.status !== "void").length)} danger={claims.some((claim) => claim.priority === "urgent" && claim.status !== "closed")} />
          </>
        ) : (
          <>
            <Metric label={t("projects.cols.orders")} value={String(project.orderCount)} />
            <Metric label={t("projects.cols.value")} value={formatCurrency(Number(project.totalValue))} />
            <Metric label={t("orders.cols.remaining")} value={formatCurrency(Number(project.remaining))} danger={Number(project.remaining) > 0} />
            <Metric label={t("orders.cols.status")} value={t(`projects.status.${project.status}` as never)} />
          </>
        )}
      </div>

      {project.serviceType && serviceOptions && (
        <div className="mb-5 space-y-4">
          <ProjectServiceTabs initialActive="overview">
          <ProjectServiceTab id="overview" label={t("nav.groups.overview")}>
          <section className="rounded-card border border-primary-200 bg-primary-50/60 p-4 dark:border-primary-900 dark:bg-primary-950/20">
            <div className="mb-3">
              <Text as="h2" weight="semibold" text={t("services.workflow.title")} />
              <Text as="p" variant="muted" size="sm" className="mt-1 max-w-3xl" text={t("services.workflow.hint")} />
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              <WorkflowStep href="#assets" number="1" title={t("services.workflow.asset")} hint={t("services.workflow.assetHint")} count={assets.length} />
              <WorkflowStep href="#maintenance" number="2" title={t("services.workflow.maintenance")} hint={t("services.workflow.maintenanceHint")} count={maintenancePlans.filter((plan) => plan.isActive).length} />
              <WorkflowStep href="#warranty" number="3" title={t("services.workflow.warranty")} hint={t("services.workflow.warrantyHint")} count={claims.filter((claim) => claim.status !== "closed" && claim.status !== "void").length} />
            </div>
          </section>
          <Section
            title={t("services.timeline.title")}
            description={t("services.timeline.summary")}
            collapsible={false}
          >
            {timeline.length <= 1 ? (
              <Text variant="muted" size="sm" text={t("services.timeline.empty")} />
            ) : (
              <div className="space-y-3">
                {timeline.slice(0, 12).map((event) => (
                  <div key={event.id} className="flex items-start gap-3 border-b border-border-soft pb-3 last:border-b-0 last:pb-0">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary-600" />
                    <div className="min-w-0 flex-1">
                      <Text as="div" size="sm" weight="medium" text={event.label} />
                      <Text as="div" size="xs" variant="muted" text={`${formatDate(event.at)}${event.detail ? ` · ${event.detail}` : ""}`} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
          {projectOverviewDetails}
          </ProjectServiceTab>
          <ProjectServiceTab id="documents" label={t("services.documents.title")} count={handoverDocuments.length}>
          <Section
            title={t("services.documents.title")}
            description={t("services.documents.summary", { count: handoverDocuments.length })}
            action={<ServiceHandoverEditor projectId={project.id} jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))} />}
          >
            {handoverDocuments.length === 0 ? (
              <Text variant="muted" size="sm" text={t("services.documents.empty")} />
            ) : (
              <div className="space-y-3">
                {handoverDocuments.map((document) => (
                  <div key={document.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-border-soft pb-3 last:border-b-0">
                    <div className="min-w-0 flex-1">
                      <Text as="div" weight="semibold" size="sm" text={`${t(`services.documents.${document.type}` as never)} · ${document.title}`} />
                      <Text as="div" variant="muted" size="xs" text={`${t(`services.documents.status.${document.status}` as never)}${document.signedBy ? ` · ${document.signedBy}` : ""}${document.signedAt ? ` · ${document.signedAt}` : ""}`} />
                      {document.content && <Text as="p" size="sm" variant="muted" className="mt-1 whitespace-pre-wrap" text={document.content} />}
                      {document.photoUrls.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{document.photoUrls.map((url) => <a key={url} href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 min-w-11 items-center text-xs font-semibold text-primary-600 hover:underline lg:min-h-0 lg:min-w-0">{t("services.documents.photoLink")}</a>)}</div>}
                    </div>
                    <div className="flex items-center gap-2">
                      <DirectPrintButton href={`/projects/${project.id}/documents/${document.id}/print`} className="inline-flex min-h-11 min-w-11 items-center text-xs font-semibold text-primary-600 hover:underline lg:min-h-0 lg:min-w-0">{t("services.documents.print")}</DirectPrintButton>
                      <ServiceHandoverEditor projectId={project.id} jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))} initial={document} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Section>
          </ProjectServiceTab>

          <ProjectServiceTab id="maintenance" label={t("services.maintenance.title")} count={maintenancePlans.filter((plan) => plan.isActive).length}>
          <Section
            id="maintenance"
            title={t("services.maintenance.title")}
            description={t("services.maintenance.summary", { count: maintenancePlans.filter((plan) => plan.isActive).length })}
            action={<div className="[&_button]:min-h-11 lg:[&_button]:min-h-0"><ServiceMaintenanceEditor projectId={project.id} projectServiceType={project.serviceType} assets={assets.map((asset) => ({ id: asset.id, name: asset.name, serialNumber: asset.serialNumber }))} staff={serviceOptions.assigneeOptions} /></div>}
          >
            {maintenancePlans.length === 0 ? (
              <Text variant="muted" size="sm" text={t("services.maintenance.empty")} />
            ) : (
              <>
              <div data-mobile-record="maintenance" className="space-y-3 lg:hidden">
                {maintenancePlans.map((plan) => (
                  <MobileRecordCard
                    key={plan.id}
                    title={plan.title}
                    subtitle={plan.assetName ?? t("services.assets.noProduct")}
                    status={(
                      <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${plan.isActive ? "bg-ok-soft text-ok" : "bg-surface-2 text-slate-500"}`}>
                        {t(plan.isActive ? "services.maintenance.active" : "services.maintenance.paused")}
                      </span>
                    )}
                    className="[&_button]:min-h-11 [&_h3]:break-words [&_h3]:whitespace-normal"
                    actions={<ServiceMaintenanceEditor projectId={project.id} projectServiceType={project.serviceType} assets={assets.map((asset) => ({ id: asset.id, name: asset.name, serialNumber: asset.serialNumber }))} staff={serviceOptions.assigneeOptions} initial={plan} />}
                  >
                    <MobileRecordField label={t("services.maintenance.nextDueOn")} value={plan.nextDueOn} />
                    <MobileRecordField label={t("services.fields.assignee")} value={plan.assignedToName ?? t("services.fields.unassigned")} />
                    <MobileRecordField label={t("services.maintenance.interval")} value={`${plan.intervalDays} ${t("services.maintenance.days")}`} />
                    <MobileRecordField className="col-span-2 [&_dd]:break-words [&_dd]:whitespace-normal" label={t("customers.fields.note")} value={plan.note ?? "—"} />
                  </MobileRecordCard>
                ))}
              </div>
              <div className="hidden space-y-2 lg:block">
                {maintenancePlans.map((plan) => (
                  <div key={plan.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft pb-2 last:border-b-0">
                    <div>
                      <Text size="sm" weight="medium" text={plan.title} />
                      <Text size="xs" variant="muted" text={`${plan.assetName ?? t("services.assets.noProduct")} · ${t("services.maintenance.nextDueOn")}: ${plan.nextDueOn}${plan.assignedToName ? ` · ${plan.assignedToName}` : ""}`} />
                    </div>
                    <ServiceMaintenanceEditor projectId={project.id} projectServiceType={project.serviceType} assets={assets.map((asset) => ({ id: asset.id, name: asset.name, serialNumber: asset.serialNumber }))} staff={serviceOptions.assigneeOptions} initial={plan} />
                  </div>
                ))}
              </div>
              </>
            )}
          </Section>
          </ProjectServiceTab>

          <ProjectServiceTab id="costs" label={t("services.costs.title")} count={costEntries.length}>
          <Section
            title={t("services.costs.title")}
            description={t("services.costs.summary", { count: costEntries.length })}
            action={<div className="[&_button]:min-h-11 lg:[&_button]:min-h-0"><ServiceCostEditor projectId={project.id} jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))} staff={serviceOptions.assigneeOptions} /></div>}
          >
            {profitability && (
              <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-6">
                <CostMetric label={t("services.costs.revenue")} value={profitability.revenue} />
                <CostMetric label={t("services.costs.plannedMaterialCost")} value={plannedMaterialCost} />
                <CostMetric label={t("services.costs.materialCost")} value={profitability.materialCost} />
                <CostMetric label={t("services.costs.laborCost")} value={profitability.laborCost} />
                <CostMetric label={t("services.costs.otherCost")} value={profitability.otherCost} />
                <CostMetric label={t("services.costs.grossProfit")} value={profitability.grossProfit} tone={profitability.grossProfit >= 0 ? "text-ok" : "text-er"} />
              </div>
            )}
            {costEntries.length === 0 ? (
              <Text variant="muted" size="sm" text={t("services.costs.empty")} />
            ) : (
              <>
              <div data-mobile-record="cost" className="space-y-3 lg:hidden">
                {costEntries.map((entry) => (
                  <MobileRecordCard
                    key={entry.id}
                    title={entry.description}
                    subtitle={entry.incurredOn}
                    status={<span className="rounded-full bg-surface-2 px-2 py-1 text-[11px] font-bold text-slate-600">{t(`services.costs.${entry.type}` as never)}</span>}
                    className="[&_button]:min-h-11 [&_h3]:break-words [&_h3]:whitespace-normal"
                    actions={<ServiceCostEditor projectId={project.id} jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))} staff={serviceOptions.assigneeOptions} initial={entry} />}
                  >
                    <MobileRecordField label={t("services.costs.staff")} value={entry.staffName ?? t("services.fields.unassigned")} />
                    <MobileRecordField label={t("services.costs.total")} value={formatCurrency(Number(entry.amount))} />
                    <MobileRecordField label={t("services.costs.quantity")} value={Number(entry.quantity)} />
                    <MobileRecordField label={t("services.costs.unitCost")} value={formatCurrency(Number(entry.unitCost))} />
                    <MobileRecordField className="col-span-2 [&_dd]:break-words [&_dd]:whitespace-normal" label={t("customers.fields.note")} value={entry.note ?? "—"} />
                  </MobileRecordCard>
                ))}
              </div>
              <div className="hidden space-y-2 lg:block">
                {costEntries.map((entry) => (
                  <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft pb-2 last:border-b-0">
                    <div className="min-w-0">
                      <Text size="sm" weight="medium" text={`${t(`services.costs.${entry.type}` as never)} · ${entry.description}`} />
                      <Text size="xs" variant="muted" text={`${entry.incurredOn}${entry.staffName ? ` · ${entry.staffName}` : ""}${entry.note ? ` · ${entry.note}` : ""}`} />
                    </div>
                    <div className="flex items-center gap-3">
                      <Text size="sm" weight="semibold" text={formatCurrency(Number(entry.amount))} />
                      <ServiceCostEditor projectId={project.id} jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))} staff={serviceOptions.assigneeOptions} initial={entry} />
                    </div>
                  </div>
                ))}
              </div>
              </>
            )}
          </Section>
          </ProjectServiceTab>

          <ProjectServiceTab id="jobs" label={t("services.tabs.jobs")} count={jobs.length}>
          <Section
            title={t("services.tabs.jobs")}
            description={t("services.summary.openJobs", { count: jobs.filter((job) => job.status !== "completed" && job.status !== "cancelled").length })}
            action={<ServiceJobQuickCreate projects={[{ id: project.id, name: project.name, serviceType: project.serviceType }]} assignees={serviceOptions.assigneeOptions} />}
          >
            {jobs.length === 0 ? (
              <Text variant="muted" size="sm" text={t("services.jobs.empty")} />
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {jobs.map((job) => (
                  <div key={job.id} className="rounded-card border border-border-soft bg-surface-2 p-3">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <Text as="div" weight="semibold" text={`${job.code} · ${job.title}`} />
                        <Text as="div" variant="muted" size="xs" className="mt-0.5" text={`${t(`services.types.${job.serviceType}` as never)} · ${job.assignedToName ?? t("services.fields.unassigned")}`} />
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <ServiceJobEdit job={job} projectType={project.serviceType ?? job.serviceType} assignees={serviceOptions.assigneeOptions} orders={orders.map((order) => ({ id: order.id, code: order.code, status: order.status }))} />
                        <ServiceJobStatusAction jobId={job.id} status={job.status} />
                      </div>
                    </div>
                    {job.description && <Text as="p" size="sm" variant="muted" className="mb-3" text={job.description} />}
                    {(job.quoteOrderId || job.materialOrderId) && (
                      <div className="mb-3 flex flex-wrap gap-3 text-xs">
                        {job.quoteOrderId && <OrderDetailLink orderId={job.quoteOrderId} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary-600 hover:underline lg:min-h-0 lg:min-w-0">{t("services.fields.quote")}</OrderDetailLink>}
                        {job.materialOrderId && <OrderDetailLink orderId={job.materialOrderId} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-primary-600 hover:underline lg:min-h-0 lg:min-w-0">{t("services.fields.materialOrder")}</OrderDetailLink>}
                      </div>
                    )}
                    <ServiceChecklistEditor
                      jobId={job.id}
                      checklist={job.checklist}
                      checklistVersion={job.checklistVersion ?? 1}
                      storeId={storeId}
                      scopeId={offlineScopeId}
                      relayEnabled={serviceFieldRelayEnabled}
                      canEdit={canManage || (serviceFieldRelayEnabled && canEditFieldService)}
                    />
                    {statusLogs.some((log) => log.jobId === job.id) && (
                      <div className="mt-3 border-t border-border-soft pt-3">
                        <Text as="div" weight="semibold" size="xs" className="mb-2" tx="services.fields.history" />
                        <div className="space-y-2">
                          {statusLogs.filter((log) => log.jobId === job.id).slice(0, 5).map((log) => (
                            <div key={log.id} className="text-xs text-slate-500">
                              <span className="font-medium text-slate-700 dark:text-slate-200">{t(`services.jobStatuses.${log.toStatus}` as never)}</span>
                              {` · ${formatDate(log.createdAt)}${log.createdByName ? ` · ${log.createdByName}` : ""}`}
                              {log.note && <div className="mt-0.5">{log.note}</div>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Section>
          </ProjectServiceTab>

          <ProjectServiceTab id="assets" label={t("services.fields.assets")} count={assets.length}>
          <Section
            id="assets"
            title={t("services.fields.assets")}
            description={`${t("services.summary.assets", { count: assets.length })} · ${t("services.assets.afterInstallHint")}`}
            action={<div className="[&_button]:min-h-11 lg:[&_button]:min-h-0"><InstalledAssetQuickCreate projectId={project.id} serviceType={project.serviceType} jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))} /></div>}
          >
            {assets.length === 0 ? (
              <Text variant="muted" size="sm" text={t("services.assets.empty")} />
            ) : (
              <>
              <div data-mobile-record="asset" className="space-y-3 lg:hidden">
                {assets.map((asset) => (
                  <MobileRecordCard
                    key={asset.id}
                    title={asset.name}
                    subtitle={[asset.brand, asset.model].filter(Boolean).join(" · ") || t("services.fields.asset")}
                    status={<span className="rounded-full bg-in-soft px-2 py-1 text-[11px] font-bold text-in">{t(`services.assetStatuses.${asset.status}` as never)}</span>}
                    className="[&_button]:min-h-11 [&_h3]:break-words [&_h3]:whitespace-normal"
                    actions={<InstalledAssetQuickCreate projectId={project.id} jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))} initial={asset} />}
                  >
                    <MobileRecordField label={t("services.fields.serialNumber")} value={<span className="font-mono">{asset.serialNumber ?? "—"}</span>} />
                    <MobileRecordField label={t("services.fields.location")} value={asset.locationLabel ?? "—"} />
                    <MobileRecordField label={t("services.fields.macAddress")} value={<span className="font-mono">{asset.macAddress ?? "—"}</span>} />
                    <MobileRecordField label={t("services.tabs.warranty")} value={asset.customerWarrantyEndsOn ? formatDate(asset.customerWarrantyEndsOn) : "—"} />
                  </MobileRecordCard>
                ))}
              </div>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[760px] text-sm">
                  <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="py-2 pr-3">{t("services.fields.asset")}</th><th className="px-3 py-2">{t("services.fields.serialNumber")}</th><th className="px-3 py-2">{t("services.fields.location")}</th><th className="px-3 py-2">{t("services.fields.macAddress")}</th><th className="px-3 py-2">{t("orders.cols.status")}</th><th className="py-2 pl-3">{t("services.tabs.warranty")}</th><th /></tr></thead>
                  <tbody className="divide-y divide-border-soft">
                    {assets.map((asset) => <tr key={asset.id}><td className="py-2 pr-3 font-medium">{asset.name}<div className="text-xs font-normal text-slate-500">{[asset.brand, asset.model].filter(Boolean).join(" · ")}</div></td><td className="px-3 py-2 font-mono text-xs">{asset.serialNumber ?? "—"}</td><td className="px-3 py-2">{asset.locationLabel ?? "—"}</td><td className="px-3 py-2 font-mono text-xs">{asset.macAddress ?? "—"}</td><td className="px-3 py-2">{t(`services.assetStatuses.${asset.status}` as never)}</td><td className="py-2 pl-3">{asset.customerWarrantyEndsOn ? formatDate(asset.customerWarrantyEndsOn) : "—"}</td><td className="pl-3 text-right"><InstalledAssetQuickCreate projectId={project.id} jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))} initial={asset} /></td></tr>)}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </Section>
          </ProjectServiceTab>

          <ProjectServiceTab id="warranty" label={t("services.tabs.warranty")} count={claims.filter((claim) => claim.status !== "closed" && claim.status !== "void").length}>
          <Section
            id="warranty"
            title={t("services.tabs.warranty")}
            description={t("services.summary.openClaims", { count: claims.filter((claim) => claim.status !== "closed" && claim.status !== "void").length })}
            action={<WarrantyClaimQuickCreate
              projects={[{ id: project.id, name: project.name, serviceType: project.serviceType }]}
              jobs={jobs.map((job) => ({ id: job.id, projectId: project.id, code: job.code, title: job.title }))}
              assets={assets.map((asset) => ({ id: asset.id, projectId: project.id, jobId: asset.jobId, name: asset.name, serialNumber: asset.serialNumber }))}
            />}
          >
            {claims.length === 0 ? (
              <Text variant="muted" size="sm" text={t("services.warranty.empty")} />
            ) : (
              <>
              <div data-mobile-record="warranty" className="space-y-3 lg:hidden">
                {claims.map((claim) => (
                  <MobileRecordCard
                    key={claim.id}
                    title={`${claim.code} · ${claim.title}`}
                    subtitle={`${formatDate(claim.reportedAt)}${claim.assetName ? ` · ${claim.assetName}` : ""}`}
                    status={<span className="rounded-full bg-warn-soft px-2 py-1 text-[11px] font-bold text-warn">{t(`services.claimStatuses.${claim.status}` as never)}</span>}
                    className="[&_button]:min-h-11 [&_h3]:break-words [&_h3]:whitespace-normal"
                    actions={(
                      <div className="flex w-full flex-wrap items-center gap-2 [&_button]:min-h-11">
                        <WarrantyClaimQuickCreate
                          projects={[{ id: project.id, name: project.name, serviceType: project.serviceType }]}
                          jobs={jobs.map((job) => ({ id: job.id, projectId: project.id, code: job.code, title: job.title }))}
                          assets={assets.map((asset) => ({ id: asset.id, projectId: project.id, jobId: asset.jobId, name: asset.name, serialNumber: asset.serialNumber }))}
                          initial={claim}
                        />
                        <WarrantyClaimStatusAction claimId={claim.id} status={claim.status} diagnosis={claim.diagnosis} resolution={claim.resolution} />
                      </div>
                    )}
                  >
                    <MobileRecordField label={t("services.fields.priority")} value={t(`services.priorities.${claim.priority}` as never)} />
                    <MobileRecordField
                      label={t("services.fields.cost")}
                      value={formatCurrency(Number(claim.laborCharge) + Number(claim.materialCharge))}
                    />
                    <MobileRecordField className="col-span-2 [&_dd]:break-words [&_dd]:whitespace-normal" label={t("services.fields.description")} value={claim.description ?? "—"} />
                    <MobileRecordField className="col-span-2 [&_dd]:break-words [&_dd]:whitespace-normal" label={t("services.fields.diagnosis")} value={claim.diagnosis ?? "—"} />
                    <MobileRecordField className="col-span-2 [&_dd]:break-words [&_dd]:whitespace-normal" label={t("services.fields.resolution")} value={claim.resolution ?? "—"} />
                  </MobileRecordCard>
                ))}
              </div>
              <div className="hidden space-y-2 lg:block">
                {claims.map((claim) => (
                  <div key={claim.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-border-soft pb-3 last:border-b-0">
                    <div className="min-w-0 flex-1">
                      <Text as="div" weight="semibold" size="sm" text={`${claim.code} · ${claim.title}`} />
                      <Text as="div" variant="muted" size="xs" text={`${formatDate(claim.reportedAt)}${claim.assetName ? ` · ${claim.assetName}` : ""}`} />
                      {claim.description && <Text as="p" size="xs" variant="muted" className="mt-1" text={claim.description} />}
                      {(Number(claim.laborCharge) > 0 || Number(claim.materialCharge) > 0) && (
                        <Text as="div" size="xs" className="mt-1" text={`${t("services.fields.cost")}: ${formatCurrency(Number(claim.laborCharge) + Number(claim.materialCharge))}`} />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <WarrantyClaimQuickCreate
                        projects={[{ id: project.id, name: project.name, serviceType: project.serviceType }]}
                        jobs={jobs.map((job) => ({ id: job.id, projectId: project.id, code: job.code, title: job.title }))}
                        assets={assets.map((asset) => ({ id: asset.id, projectId: project.id, jobId: asset.jobId, name: asset.name, serialNumber: asset.serialNumber }))}
                        initial={claim}
                      />
                      <WarrantyClaimStatusAction claimId={claim.id} status={claim.status} diagnosis={claim.diagnosis} resolution={claim.resolution} />
                    </div>
                  </div>
                ))}
              </div>
              </>
            )}
          </Section>
          </ProjectServiceTab>

          <ProjectServiceTab id="materials" label={t("services.materials.title")} count={materials.length}>
          <Section
            title={t("services.materials.title")}
            description={t("services.materials.summary", { count: materials.length })}
            action={<div className="[&_button]:min-h-11 lg:[&_button]:min-h-0"><ServiceMaterialEditor jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))} /></div>}
          >
            {materials.length === 0 ? (
              <Text variant="muted" size="sm" text={t("services.materials.empty")} />
            ) : (
              <>
              <div data-mobile-record="material" className="space-y-3 lg:hidden">
                {materials.map((material) => (
                  <MobileRecordCard
                    key={material.id}
                    title={material.productName}
                    subtitle={`${material.sku} · ${material.jobCode} · ${material.jobTitle}`}
                    className="[&_button]:min-h-11 [&_h3]:break-words [&_h3]:whitespace-normal"
                    actions={(
                      <div className="flex w-full flex-wrap items-center gap-2 [&_button]:min-h-11">
                        <ServiceMaterialReservation material={material} warehouses={serviceOptions.warehouseOptions} />
                        <ServiceMaterialStockSync material={material} warehouses={serviceOptions.warehouseOptions} />
                        <ServiceMaterialEditor
                          jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))}
                          initial={material}
                        />
                      </div>
                    )}
                  >
                    <MobileRecordField label={t("services.materials.planned")} value={`${Number(material.plannedQuantity)} ${material.unitName}`} />
                    <MobileRecordField label={t("services.materials.used")} value={`${Number(material.usedQuantity)} ${material.unitName}`} />
                    <MobileRecordField label={t("services.materials.unit")} value={material.unitName} />
                    <MobileRecordField className="col-span-2 [&_dd]:break-words [&_dd]:whitespace-normal" label={t("customers.fields.note")} value={material.note ?? "—"} />
                  </MobileRecordCard>
                ))}
              </div>
              <div className="hidden space-y-2 lg:block">
                {materials.map((material) => (
                  <div key={material.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft pb-2 last:border-b-0">
                    <div>
                      <Text size="sm" weight="medium" text={`${material.sku} · ${material.productName}`} />
                      <Text size="xs" variant="muted" text={`${material.jobCode} · ${material.jobTitle}`} />
                    </div>
                    <div className="flex items-center gap-3">
                      <Text size="sm" text={`${t("services.materials.used")}: ${Number(material.usedQuantity)} / ${Number(material.plannedQuantity)} ${material.unitName}`} />
                      <ServiceMaterialReservation material={material} warehouses={serviceOptions.warehouseOptions} />
                      <ServiceMaterialStockSync material={material} warehouses={serviceOptions.warehouseOptions} />
                      <ServiceMaterialEditor
                        jobs={jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))}
                        initial={material}
                      />
                    </div>
                  </div>
                ))}
              </div>
              </>
            )}
          </Section>
          </ProjectServiceTab>
          </ProjectServiceTabs>
        </div>
      )}

      {!project.serviceType && (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
        <div className="bg-surface border border-border rounded-card p-4 text-sm space-y-3">
          <Info label={t("projects.cols.name")} value={project.name} />
          <Info label={t("orders.cols.customer")} value={<PartnerDetailLink kind="customer" partnerId={project.customerId} name={project.customerName ?? "—"} />} />
          {project.serviceType && <Info label={t("services.fields.type")} value={t(`services.types.${project.serviceType}` as never)} />}
          {project.serviceStage && <Info label={t("services.fields.stage")} value={t(`services.stages.${project.serviceStage}` as never)} />}
          <Info label={t("customers.fields.address")} value={project.address ?? "—"} />
          {project.siteContactName && <Info label={t("services.fields.siteContactName")} value={`${project.siteContactName}${project.siteContactPhone ? ` · ${project.siteContactPhone}` : ""}`} />}
          {project.targetEndsOn && <Info label={t("services.fields.targetEndsOn")} value={formatDate(project.targetEndsOn)} />}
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
      )}
    </>
  );
}

type ProjectOverviewDetailsProps = {
  project: ProjectDetail["project"];
  orders: ProjectDetail["orders"];
  t: Translator;
};

function ProjectOverviewDetails({ project, orders, t }: ProjectOverviewDetailsProps) {
  return (
    <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className="bg-surface border border-border rounded-card p-4 text-sm space-y-3">
        <Info label={t("projects.cols.name")} value={project.name} />
        <Info label={t("orders.cols.customer")} value={<PartnerDetailLink kind="customer" partnerId={project.customerId} name={project.customerName ?? "—"} />} />
        {project.serviceType && <Info label={t("services.fields.type")} value={t(`services.types.${project.serviceType}` as never)} />}
        {project.serviceStage && <Info label={t("services.fields.stage")} value={t(`services.stages.${project.serviceStage}` as never)} />}
        <Info label={t("customers.fields.address")} value={project.address ?? "—"} />
        {project.siteContactName && <Info label={t("services.fields.siteContactName")} value={`${project.siteContactName}${project.siteContactPhone ? ` · ${project.siteContactPhone}` : ""}`} />}
        {project.targetEndsOn && <Info label={t("services.fields.targetEndsOn")} value={formatDate(project.targetEndsOn)} />}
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
  );
}

function RelatedOrders({ orders, t }: Pick<ProjectOverviewDetailsProps, "orders" | "t">) {
  return (
    <>
      <div data-mobile-record="order" className="space-y-3 p-3 lg:hidden">
        {orders.map((order) => {
          const remaining = Number(order.total) - Number(order.amountPaid) - Number(order.debtDeductRefund ?? 0);
          return (
            <MobileRecordCard
              key={order.id}
              title={(
                <OrderDetailLink orderId={order.id} className="inline-flex min-h-11 items-center text-primary-600 hover:underline min-w-11">
                  {order.code}
                </OrderDetailLink>
              )}
              subtitle={<>{formatDate(order.createdAt)} · <PartnerDetailLink kind="customer" partnerId={order.customerId} name={order.customerName ?? t("orders.walkIn")} openInCurrentTab /></>}
              status={<div className="flex flex-wrap justify-end gap-1.5"><OrderStatusBadge status={order.status} /><PaymentStatusBadge status={order.paymentStatus} /></div>}
            >
              <MobileRecordField label={t("orders.cols.total")} value={formatCurrency(Number(order.total))} />
              <MobileRecordField
                label={t("orders.cols.remaining")}
                value={remaining > 0 ? formatCurrency(remaining) : "—"}
                tone={remaining > 0 ? "danger" : "neutral"}
              />
            </MobileRecordCard>
          );
        })}
      </div>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="bg-canvas text-left text-xs uppercase text-slate-500">
              <th className="px-4 py-2.5 font-semibold">{t("orders.cols.code")}</th>
              <th className="px-4 py-2.5 font-semibold">{t("orders.cols.date")}</th>
              <th className="px-4 py-2.5 font-semibold">{t("orders.cols.customer")}</th>
              <th className="px-4 py-2.5 font-semibold">{t("orders.cols.status")}</th>
              <th className="px-4 py-2.5 text-right font-semibold">{t("orders.cols.total")}</th>
              <th className="px-4 py-2.5 text-right font-semibold">{t("orders.cols.remaining")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-soft">
            {orders.map((order) => {
              const remaining = Number(order.total) - Number(order.amountPaid) - Number(order.debtDeductRefund ?? 0);
              return (
                <tr key={order.id}>
                  <td className="px-4 py-3"><OrderDetailLink orderId={order.id} className="font-semibold text-primary-600 hover:underline">{order.code}</OrderDetailLink></td>
                  <td className="px-4 py-3 text-slate-500">{formatDate(order.createdAt)}</td>
                  <td className="px-4 py-3"><PartnerDetailLink kind="customer" partnerId={order.customerId} name={order.customerName ?? t("orders.walkIn")} openInCurrentTab /></td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-1.5"><OrderStatusBadge status={order.status} /><PaymentStatusBadge status={order.paymentStatus} /></div></td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatCurrency(Number(order.total))}</td>
                  <td className="px-4 py-3 text-right font-semibold text-er tabular-nums">{remaining > 0 ? formatCurrency(remaining) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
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

function CostMetric({ label, value, tone = "" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-lg bg-surface-2 px-3 py-2">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className={`mt-1 text-sm font-semibold tabular-nums ${tone}`}>{formatCurrency(value)}</div>
    </div>
  );
}

function WorkflowStep({ href, number, title, hint, count }: { href: string; number: string; title: string; hint: string; count: number }) {
  return (
    <a href={href} className="group block rounded-xl border border-primary-100 bg-surface px-3 py-3 transition-colors hover:border-primary-300 hover:bg-white dark:border-primary-900/70 dark:hover:bg-slate-900 min-h-11 min-w-11">
      <div className="flex items-start gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary-600 text-xs font-bold text-white">{number}</span>
        <span className="min-w-0">
          <span className="flex items-center justify-between gap-2 text-sm font-semibold text-primary-800 dark:text-primary-200">
            <span>{title}</span>
            <span className="font-mono text-xs text-slate-500">{count}</span>
          </span>
          <span className="mt-1 block text-xs text-slate-500">{hint}</span>
        </span>
      </div>
    </a>
  );
}
