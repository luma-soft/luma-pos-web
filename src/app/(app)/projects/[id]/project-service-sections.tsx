import type { getTranslations } from "next-intl/server";
import { DirectPrintButton } from "@/components/print/direct-print-button";
import { OrderDetailLink } from "@/components/order-detail-link";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import { MobileRecordCard, MobileRecordField } from "@/components/mobile-ui";
import { Section } from "@/components/ui/section";
import { Text } from "@/components/ui/text";
import type { ProjectDetail } from "@/lib/data/projects";
import type { getServiceFormOptions } from "@/lib/data/services";
import { formatCurrency, formatDate } from "@/lib/utils";
import { OrderStatusBadge, PaymentStatusBadge } from "../../orders/status-badges";
import {
  ServiceCostEditor,
  ServiceHandoverEditor,
  ServiceMaintenanceEditor,
  ServiceMaterialEditor,
  ServiceMaterialReservation,
  ServiceMaterialStockSync,
  WarrantyClaimQuickCreate,
  WarrantyClaimStatusAction,
} from "../../services/service-widgets";

type SectionProps = {
  detail: ProjectDetail;
  serviceOptions: Awaited<ReturnType<typeof getServiceFormOptions>>;
  t: Awaited<ReturnType<typeof getTranslations>>;
};

// Manager sections of a service project, shown inside the tabs of
// ProjectSimpleExperience.

export function ProjectHandoverSection({ detail, t }: Omit<SectionProps, "serviceOptions">) {
  const { project, jobs, handoverDocuments } = detail;
  return (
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
  );
}

export function ProjectMaterialsSection({ detail, serviceOptions, t }: SectionProps) {
  const { jobs, materials } = detail;
  const closedJobIds = new Set(jobs.filter((job) => job.status === "completed" || job.status === "cancelled").map((job) => job.id));
  return (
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
                  <ServiceMaterialReservation material={material} warehouses={serviceOptions.warehouseOptions} jobClosed={closedJobIds.has(material.jobId)} />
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
                <Text as="div" size="sm" weight="medium" text={`${material.sku} · ${material.productName}`} />
                <Text as="div" size="xs" variant="muted" text={`${material.jobCode} · ${material.jobTitle}`} />
              </div>
              <div className="flex items-center gap-3">
                <Text size="sm" text={`${t("services.materials.used")}: ${Number(material.usedQuantity)} / ${Number(material.plannedQuantity)} ${material.unitName}`} />
                <ServiceMaterialReservation material={material} warehouses={serviceOptions.warehouseOptions} jobClosed={closedJobIds.has(material.jobId)} />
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
  );
}

export function ProjectCostsSection({ detail, serviceOptions, t }: SectionProps) {
  const { project, jobs, costEntries, profitability, plannedMaterialCost } = detail;
  return (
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
                <Text as="div" size="sm" weight="medium" text={`${t(`services.costs.${entry.type}` as never)} · ${entry.description}`} />
                <Text as="div" size="xs" variant="muted" text={`${entry.incurredOn}${entry.staffName ? ` · ${entry.staffName}` : ""}${entry.note ? ` · ${entry.note}` : ""}`} />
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
  );
}

export function ProjectWarrantySection({ detail, t }: Omit<SectionProps, "serviceOptions">) {
  const { project, jobs, assets, claims } = detail;
  return (
    <Section
      id="warranty"
      title={t("services.tabs.warranty")}
      description={t("services.summary.openClaims", { count: claims.filter((claim) => claim.status !== "closed" && claim.status !== "void").length })}
      action={<WarrantyClaimQuickCreate
        projects={[{ id: project.id, name: project.name, serviceType: project.serviceType }]}
        jobs={jobs.map((job) => ({ id: job.id, projectId: project.id, code: job.code, title: job.title }))}
        assets={assets.map((asset) => ({ id: asset.id, projectId: project.id, jobId: asset.jobId, name: asset.name, serialNumber: asset.serialNumber, warrantyEndsOn: asset.customerWarrantyEndsOn }))}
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
                    assets={assets.map((asset) => ({ id: asset.id, projectId: project.id, jobId: asset.jobId, name: asset.name, serialNumber: asset.serialNumber, warrantyEndsOn: asset.customerWarrantyEndsOn }))}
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
                  assets={assets.map((asset) => ({ id: asset.id, projectId: project.id, jobId: asset.jobId, name: asset.name, serialNumber: asset.serialNumber, warrantyEndsOn: asset.customerWarrantyEndsOn }))}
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
  );
}

export function ProjectMaintenanceSection({ detail, serviceOptions, t }: SectionProps) {
  const { project, assets, maintenancePlans } = detail;
  return (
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
              subtitle={plan.assetName ?? t("services.maintenance.wholeProject")}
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
                <Text as="div" size="sm" weight="medium" text={plan.title} />
                <Text as="div" size="xs" variant="muted" text={`${plan.assetName ?? t("services.maintenance.wholeProject")} · ${t("services.maintenance.nextDueOn")}: ${plan.nextDueOn}${plan.assignedToName ? ` · ${plan.assignedToName}` : ""}`} />
              </div>
              <ServiceMaintenanceEditor projectId={project.id} projectServiceType={project.serviceType} assets={assets.map((asset) => ({ id: asset.id, name: asset.name, serialNumber: asset.serialNumber }))} staff={serviceOptions.assigneeOptions} initial={plan} />
            </div>
          ))}
        </div>
        </>
      )}
    </Section>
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

export function RelatedOrders({ orders, t }: { orders: ProjectDetail["orders"]; t: SectionProps["t"] }) {
  return (
    <>
      <div data-mobile-record="order" className="space-y-3 p-3 lg:hidden">
        {orders.map((order) => {
          const remaining = order.amountDue;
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
              const remaining = order.amountDue;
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
