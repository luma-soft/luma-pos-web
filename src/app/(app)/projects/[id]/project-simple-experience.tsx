import {
  ChevronRight,
  ClipboardCheck,
  CheckCircle2,
  FileCheck2,
  FileStack,
  House,
  Images,
  MapPin,
  NotebookPen,
  Package,
  Server,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { getTranslations } from "next-intl/server";

import type { ProjectDetail } from "@/lib/data/projects";
import { PartnerDetailLink } from "@/components/partner-detail-link";
import type { getServiceFormOptions } from "@/lib/data/services";
import {
  InstalledAssetQuickCreate,
  ServiceChecklistEditor,
  ServiceJobEdit,
  ServiceJobQuickCreate,
  ServiceJobStatusAction,
} from "../../services/service-widgets";
import { InstalledAssetPhotoThumbnail } from "./installed-asset-photo-thumbnail";
import { InstalledAssetDeleteButton } from "./installed-asset-delete-button";
import {
  CoordinatedProjectMediaPanel,
  ProjectMediaUploadCoordinator,
} from "./project-media-panel";
import { ProjectCompletionButton } from "./project-completion-button";
import { ProjectServiceTab, ProjectServiceTabButton, ProjectServiceTabs } from "./project-service-tabs";
import { ProjectNotesClient } from "./notes/project-notes-client";
import { BUSINESS_TIME_ZONE } from "@/lib/dates/business-date";
import { FitText } from "@/components/fit-text";
import {
  ProjectCostsSection,
  ProjectHandoverSection,
  ProjectMaintenanceSection,
  ProjectMaterialsSection,
  ProjectWarrantySection,
  RelatedOrders,
} from "./project-service-sections";
import { ProjectCustomerRequests } from "./project-customer-requests";

type ServiceOptions = Awaited<ReturnType<typeof getServiceFormOptions>>;

export async function ProjectSimpleExperience({
  detail,
  serviceOptions,
  canManage,
  offlineScopeId,
  storeId,
  serviceFieldRelayEnabled,
  canEditFieldService,
}: {
  detail: ProjectDetail;
  serviceOptions: ServiceOptions;
  canManage: boolean;
  offlineScopeId?: string;
  storeId?: string;
  serviceFieldRelayEnabled: boolean;
  canEditFieldService: boolean;
}) {
  const t = await getTranslations();
  const { project, assets } = detail;
  const openClaims = detail.claims.filter((claim) => claim.status !== "closed" && claim.status !== "void").length;
  const completed = project.status === "done";
  const installedCount = assets.filter((asset) => asset.status === "installed").length;

  return (
    <div className="mx-auto max-w-6xl space-y-4 max-lg:space-y-ios-section max-lg:px-ios-inset max-lg:pb-[calc(env(safe-area-inset-bottom)+2rem)] max-lg:pt-1" data-project-experience="simple">
      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between max-lg:rounded-[22px] max-lg:border-0 max-lg:shadow-none">
        <div className="grid flex-1 grid-cols-2 divide-x divide-border-soft">
          <SummaryMetric
            icon={<CheckCircle2 className="h-5 w-5" />}
            label="Trạng thái"
            value={completed ? "Hoàn thành" : "Đang thực hiện"}
          />
          <SummaryMetric
            icon={<Server className="h-5 w-5" />}
            label="Thiết bị"
            value={String(installedCount)}
          />
        </div>
        {canManage && (
          <ProjectCompletionButton projectId={project.id} completed={completed} className={completed ? "max-lg:hidden" : undefined} />
        )}
      </section>

      <ProjectMediaUploadCoordinator key={project.id} initialItems={detail.projectAttachments}>
        <ProjectServiceTabs initialActive="overview">
          <ProjectServiceTab id="overview" label="Tổng quan" icon={<House />}>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,.72fr)]">
              <section className="overflow-hidden rounded-xl border border-border bg-surface max-lg:rounded-[22px] max-lg:border-0">
                <header className="border-b border-border-soft px-4 py-3 max-lg:border-0 max-lg:px-ios-inset max-lg:pb-1 max-lg:pt-3.5">
                  <h2 className="font-semibold max-lg:text-[17px]">Thông tin công trình</h2>
                </header>
                <dl>
                  <InfoRow label="Khách hàng" value={<PartnerDetailLink kind="customer" partnerId={project.customerId} name={project.customerName ?? "—"} />} />
                  <InfoRow label="Địa chỉ" value={project.address ?? "—"} />
                  <InfoRow
                    label="Lịch dự kiến"
                    value={formatSchedule(project.startsOn, project.targetEndsOn)}
                  />
                  {project.completedAt && (
                    <InfoRow label="Ngày hoàn thành" value={formatCompletedAt(project.completedAt)} />
                  )}
                </dl>
              </section>

              <div>
                <div className="grid grid-cols-2 gap-3">
                  <QuickStat tab="devices" icon={<Server />} label="Thiết bị đã lắp" value={assets.length} />
                  <QuickStat tab="media" icon={<FileStack />} label="Ảnh & tài liệu" value={detail.projectAttachments.length} />
                </div>
              </div>
            </div>
          </ProjectServiceTab>

          <ProjectServiceTab id="jobs" label={t("services.tabs.jobs")} icon={<ClipboardCheck />} count={detail.jobs.length}>
            <section>
              <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                <h2 className="font-semibold">{t("services.tabs.jobs")}</h2>
                <p className="mt-1 text-xs text-slate-500">
                  {t("services.summary.openJobs", { count: detail.jobs.filter((job) => !["completed", "cancelled"].includes(job.status)).length })}
                </p>
                </div>
                {canManage && (
                  <ServiceJobQuickCreate
                    projects={[{ id: project.id, name: project.name, serviceType: project.serviceType }]}
                    assignees={serviceOptions.assigneeOptions}
                  />
                )}
              </header>
              {detail.jobs.length ? (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
                  {detail.jobs.map((job) => (
                    <article key={job.id} className="rounded-xl border border-border-soft bg-surface p-4 max-lg:rounded-[22px] max-lg:border-0 max-lg:p-ios-inset">
                      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-mono text-xs text-slate-500">{job.code}</p>
                          <h3 className="mt-1 font-semibold">{job.title}</h3>
                          <p className="mt-1 text-xs text-slate-500">
                            {t(`services.types.${job.serviceType}` as never)} · {job.assignedToName ?? t("services.fields.unassigned")}
                          </p>
                        </div>
                        {canManage && (
                          <div className="flex items-center gap-3">
                            <ServiceJobEdit
                              job={job}
                              projectType={project.serviceType!}
                              assignees={serviceOptions.assigneeOptions}
                              orders={detail.orders.map((order) => ({ id: order.id, code: order.code, status: order.status }))}
                            />
                            <ServiceJobStatusAction jobId={job.id} status={job.status} />
                          </div>
                        )}
                      </header>
                      {job.description && <p className="mb-3 text-sm text-slate-600">{job.description}</p>}
                      <ServiceChecklistEditor
                        jobId={job.id}
                        checklist={job.checklist}
                        checklistVersion={job.checklistVersion ?? 1}
                        storeId={storeId}
                        scopeId={offlineScopeId}
                        relayEnabled={serviceFieldRelayEnabled}
                        canEdit={canManage || (serviceFieldRelayEnabled && canEditFieldService)}
                      />
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState icon={<Wrench />} title={t("services.jobs.empty")} text={t("services.jobs.empty")} />
              )}
            </section>
          </ProjectServiceTab>

          <ProjectServiceTab id="devices" label="Thiết bị" icon={<Server />} count={assets.length}>
            <section>
              <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Thiết bị đã lắp</h2>
                  <p className="mt-1 text-xs text-slate-500">{assets.length} thiết bị trong công trình</p>
                </div>
                {canManage && (
                  <InstalledAssetQuickCreate
                    projectId={project.id}
                    serviceType={project.serviceType}
                    jobs={detail.jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))}
                  />
                )}
              </header>
              {assets.length ? (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {assets.map((asset) => (
                    <article key={asset.id} className="rounded-xl border border-border-soft bg-surface p-3 max-lg:rounded-[22px] max-lg:border-0 max-lg:p-ios-inset">
                      <div className="flex items-start gap-3">
                        <InstalledAssetPhotoThumbnail assetId={asset.id} assetName={asset.name} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold max-lg:text-[17px]"><FitText className="block truncate" title={asset.name}>{asset.name}</FitText></h3>
                              <p className="mt-1 truncate text-xs text-slate-500">
                                {[asset.brand, asset.model].filter(Boolean).join(" ") || asset.assetKind}
                              </p>
                            </div>
                            {canManage && (
                              <InstalledAssetQuickCreate
                                projectId={project.id}
                                serviceType={project.serviceType}
                                jobs={detail.jobs.map((job) => ({ id: job.id, code: job.code, title: job.title }))}
                                initial={asset}
                              />
                            )}
                          </div>
                          <div className="mt-3 space-y-1.5 text-xs text-slate-500">
                            <p className="flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{asset.locationLabel ?? "Chưa ghi vị trí"}</p>
                            <p className="font-mono">Serial: {asset.serialNumber ?? "—"}</p>
                          </div>
                        </div>
                      </div>
                      {canManage && (
                        <div className="mt-2 flex justify-end">
                          <InstalledAssetDeleteButton assetId={asset.id} assetName={asset.name} />
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <EmptyState icon={<Server />} title="Chưa có thiết bị" text="Thêm thiết bị đã lắp vào công trình." />
              )}
            </section>
          </ProjectServiceTab>

          {canManage && (
            <ProjectServiceTab id="materials" label={t("services.tabs.materialsAndCosts")} icon={<Package />} count={detail.materials.length}>
              <div className="space-y-4">
                <ProjectMaterialsSection detail={detail} serviceOptions={serviceOptions} t={t} />
                <ProjectCostsSection detail={detail} serviceOptions={serviceOptions} t={t} />
                {detail.orders.length > 0 && (
                  <section className="overflow-hidden rounded-card border border-border bg-surface">
                    <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">{t("projects.relatedOrders")}</h2>
                    <RelatedOrders orders={detail.orders} t={t} />
                  </section>
                )}
              </div>
            </ProjectServiceTab>
          )}

          {canManage && (
            <ProjectServiceTab id="documents" label={t("services.documents.title")} icon={<FileCheck2 />} count={detail.handoverDocuments.length}>
              <ProjectHandoverSection detail={detail} t={t} />
            </ProjectServiceTab>
          )}

          {canManage && (
            <ProjectServiceTab id="aftercare" label={t("services.tabs.aftercare")} icon={<ShieldCheck />} count={openClaims}>
              <div className="space-y-4">
                <ProjectWarrantySection detail={detail} t={t} />
                <ProjectMaintenanceSection detail={detail} serviceOptions={serviceOptions} t={t} />
                <ProjectCustomerRequests projectId={project.id} jobs={detail.jobs} />
              </div>
            </ProjectServiceTab>
          )}

          <ProjectServiceTab id="media" label="Ảnh & tài liệu" icon={<Images />} count={detail.projectAttachments.length}>
            <CoordinatedProjectMediaPanel projectId={project.id} canManage={canManage} />
          </ProjectServiceTab>

          <ProjectServiceTab id="notes" label="Ghi chú" icon={<NotebookPen />}>
            <ProjectNotesClient key={project.id} projectId={project.id} canManage={canManage} />
          </ProjectServiceTab>
        </ProjectServiceTabs>
      </ProjectMediaUploadCoordinator>
    </div>
  );
}

function SummaryMetric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-3 first:pl-0 last:pr-0 sm:px-5">
      <span className="text-primary-700 max-lg:text-ios-accent">{icon}</span>
      <span className="min-w-0">
        <span className="block text-xs text-slate-500 max-lg:text-[13px] max-lg:text-ios-label-secondary">{label}</span>
        <strong className="block truncate text-sm sm:text-base max-lg:text-[17px]">{value}</strong>
      </span>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 border-b border-border-soft px-4 py-3 text-sm last:border-0 max-lg:mx-ios-inset max-lg:grid-cols-[8.5rem_minmax(0,1fr)] max-lg:border-border max-lg:px-0 max-lg:py-3.5 max-lg:text-[15px]">
      <dt className="text-slate-500 max-lg:text-ios-label-secondary">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function QuickStat({ tab, icon, label, value }: { tab: string; icon: React.ReactNode; label: string; value: number }) {
  return (
    <ProjectServiceTabButton
      tab={tab}
      className="block w-full rounded-[12px] bg-surface-2 p-3 text-left transition-colors hover:bg-primary-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 active:opacity-70 max-lg:rounded-[22px] max-lg:bg-surface max-lg:p-ios-inset"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-primary-700 max-lg:text-ios-accent [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 text-slate-400" />
      </span>
      <strong className="mt-3 block font-mono text-xl tabular-nums">{value}</strong>
      <span className="mt-1 block text-xs text-slate-500">{label}</span>
    </ProjectServiceTabButton>
  );
}

function EmptyState({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-xl bg-surface-2 px-5 py-12 text-center max-lg:rounded-[22px] max-lg:bg-surface">
      <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-primary-50 text-primary-700 [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
      <h3 className="mt-3 font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-slate-500">{text}</p>
    </div>
  );
}

function formatSchedule(start: string | null, end: string | null) {
  if (!start && !end) return "—";
  if (!start) return formatProjectDay(end!);
  if (!end) return formatProjectDay(start);
  return `${formatProjectDay(start)} – ${formatProjectDay(end)}`;
}

function formatProjectDay(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

function formatCompletedAt(value: Date) {
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: BUSINESS_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(value);
}
