"use client";

import { useMobileLoadMore, type LoadMoreSource } from "@/components/mobile-load-more";
import { settleAction } from "@/lib/settle-action";
import { productDisplayName } from "@/lib/products/variant-presentation";
import { legacyText } from "@/lib/i18n/catalog-text";

import { PartnerDetailLink } from "@/components/partner-detail-link";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronRight,
  Droplets,
  Network,
  Plus,
  Server,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { DataTableShell, RowPreviewModal, stopRowToggle, type DataTableColumn } from "@/components/data-table";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { SearchableSelect } from "@/components/combobox";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/label";
import { Input, Textarea } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { Text } from "@/components/ui/text";
import { Toggle } from "@/components/ui/toggle";
import { businessDateKey, calendarDayDistance } from "@/lib/dates/business-date";
import {
  createInstalledAsset,
  createServiceJob,
  createWarrantyClaim,
  deleteServiceCostEntry,
  deleteServiceHandoverDocument,
  deleteServiceMaintenancePlan,
  releaseServiceJobMaterialReservations,
  reserveServiceJobMaterial,
  saveServiceJobMaterial,
  saveServiceCostEntry,
  saveServiceHandoverDocument,
  saveServiceMaintenancePlan,
  syncServiceJobMaterialStock,
  transitionServiceJob,
  transitionWarrantyClaim,
  updateInstalledAsset,
  updateServiceJob,
  updateServiceChecklist,
  updateWarrantyClaim,
} from "@/lib/actions/services";
import type {
  ServiceJobRow,
  ServiceProjectRow,
  WarrantyClaimRow,
} from "@/lib/data/services";
import { Routes } from "@/lib/routes";
import { PROJECT_DELETED_EVENT, type ProjectDeletedEvent } from "@/lib/projects/client-events";
import { cn, formatDate } from "@/lib/utils";
import {
  canTransitionServiceJob,
  canTransitionWarrantyClaim,
  type ServiceChecklistItem,
  type ServiceJobStatus,
  type WarrantyClaimStatus,
} from "@/lib/services/domain";
import { ProjectEdit } from "../projects/project-widgets";
import { useProductCatalog } from "@/components/product-catalog-provider";
import { InstalledAssetBatchCreate } from "./installed-asset-batch-create";
import {
  getServiceChecklistQueueEntry,
  markServiceChecklistQueueEntryFailed,
  removeServiceChecklistQueueEntry,
  saveServiceChecklistQueueEntry,
  type ServiceChecklistQueueEntry,
} from "@/lib/offline/service-checklist-store";
import { getOrCreateSyncDeviceId } from "@/lib/offline/pos-store";
import { useOfflineSyncEnabled } from "@/lib/offline/offline-sync-preference";
import { fetchSyncRelayReceipts, submitSyncRelayEvent, SyncRelayRequestError } from "@/lib/sync/relay-client";

type ProjectOption = { id: string; name: string; serviceType: string | null };
type AssigneeOption = { id: string; name: string };
type WarrantyJobOption = { id: string; projectId: string; code: string; title: string };
type WarrantyAssetOption = { id: string; projectId: string; jobId: string | null; name: string; serialNumber: string | null; warrantyEndsOn?: string | null };
type WarehouseOption = { id: string; name: string; isDefault: boolean };
type ServiceCostJobOption = { id: string; code: string; title: string };
type ServiceCostStaffOption = { id: string; name: string };
type HandoverJobOption = { id: string; code: string; title: string };
type MaintenanceStaffOption = { id: string; name: string };
type MaintenanceAssetOption = { id: string; name: string; serialNumber: string | null };

const projectTradeIcons: Record<"camera" | "electrical" | "plumbing" | "mixed", { icon: LucideIcon; tone: string }> = {
  camera: { icon: Camera, tone: "bg-primary-50 text-primary-700" },
  electrical: { icon: Zap, tone: "bg-amber-50 text-amber-700" },
  plumbing: { icon: Droplets, tone: "bg-blue-50 text-blue-700" },
  mixed: { icon: Network, tone: "bg-violet-50 text-violet-700" },
};

function ProjectTradeIcon({ type, compact = false }: { type: string | null; compact?: boolean }) {
  const resolvedType = type === "electrical" || type === "plumbing" || type === "mixed" ? type : "camera";
  const meta = projectTradeIcons[resolvedType];
  const Icon = meta.icon;
  return (
    <span
      aria-hidden="true"
      data-project-trade-icon={resolvedType}
      className={cn(
        "grid shrink-0 place-items-center rounded-xl",
        compact ? "h-7 w-7 rounded-lg" : "h-10 w-10",
        meta.tone,
      )}
    >
      <Icon className={compact ? "h-3.5 w-3.5" : "h-5 w-5"} />
    </span>
  );
}

export function ServiceDashboardFilters({
  tab,
  serviceType,
  status,
  urgency = "",
  sort = "starts_desc",
}: {
  tab: string;
  serviceType: string;
  status: string;
  urgency?: string;
  sort?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const statuses = tab === "jobs"
    ? jobStatusOptions(t)
    : tab === "warranty"
      ? claimStatusOptions(t)
      : ["planning", "quoted", "active", "paused", "completed", "warranty", "cancelled"].map((value) => ({ value, label: t(`services.stages.${value}` as never) }));

  function update(key: "type" | "status" | "urgency" | "sort", value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  }

  return (
    <div className="mt-2 flex flex-wrap gap-2">
      <Select
        size="sm"
        value={serviceType}
        onChange={(event) => update("type", event.target.value)}
        options={[
          { value: "", label: t("services.filters.allTypes") },
          ...["camera", "electrical", "plumbing", "mixed"].map((value) => ({ value, label: t(`services.types.${value}` as never) })),
        ]}
        className="min-w-36"
      />
      <Select
        size="sm"
        value={status}
        onChange={(event) => update("status", event.target.value)}
        options={tab === "projects"
          ? [
              { value: "", label: t("services.filters.allStatuses") },
              { value: "active", label: t("projects.status.active") },
              { value: "done", label: t("projects.status.done") },
            ]
          : [{ value: "", label: t("services.filters.allStatuses") }, ...statuses]}
        className="min-w-44"
      />
      {tab === "projects" && (
        <>
          <Select
            size="sm"
            value={urgency}
            onChange={(event) => update("urgency", event.target.value)}
            options={[
              { value: "", label: legacyText(locale, "38cf1b7f8dc2") },
              { value: "attention", label: legacyText(locale, "69a2b410b7ae") },
              { value: "overdue", label: legacyText(locale, "66da0e7fb240") },
            ]}
            className="min-w-40"
          />
          <Select
            size="sm"
            value={sort}
            onChange={(event) => update("sort", event.target.value)}
            options={[
              { value: "starts_desc", label: legacyText(locale, "06a23ef9fceb") },
              { value: "starts_asc", label: legacyText(locale, "734a01a52f48") },
              { value: "target_asc", label: legacyText(locale, "54508e173558") },
              { value: "target_desc", label: legacyText(locale, "7bb9cc180282") },
            ]}
            className="min-w-44"
          />
        </>
      )}
    </div>
  );
}

export function ServiceProjectMobileRow({
  row,
  renderActions,
}: {
  row: ServiceProjectRow;
  renderActions: (row: ServiceProjectRow) => ReactNode;
}) {
  const t = useTranslations();
  return (
    <article className="min-w-0 p-4">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <ProjectTradeIcon type={row.serviceType} />
          <div className="min-w-0">
            <h3 className="break-words text-sm font-semibold text-primary-600">
              <Link
                href={Routes.project(row.id)}
                className="inline-flex min-h-11 min-w-11 items-center hover:underline lg:min-h-0 lg:min-w-0"
              >
                {row.name}
              </Link>
            </h3>
          <p className="mt-1 break-words text-xs text-slate-500"><PartnerDetailLink kind="customer" partnerId={row.customerId} name={row.customerName ?? t("projects.noCustomer")} openInCurrentTab className="block w-full whitespace-normal break-words" /></p>
          </div>
        </div>
        <ChevronRight aria-hidden="true" className="mt-2 h-5 w-5 shrink-0 text-slate-400" />
      </div>
      <div className="mt-4 flex min-h-11 flex-wrap items-center gap-3 border-t border-border-soft pt-3 text-xs font-medium text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <Server className="h-4 w-4" />
          {row.assetCount} thiết bị
        </span>
        <ProjectStatusText row={row} />
        <span className="ml-auto flex items-center gap-2">
        <Link
          href={Routes.project(row.id)}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-3 text-sm font-semibold text-primary-600 transition hover:bg-primary-50"
        >
          {t("projects.viewDetail")}
        </Link>
        {renderActions(row)}
        </span>
      </div>
    </article>
  );
}

export function ServiceProjectsTable({ rows: serverRows, customers, loadMore }: {
  rows: ServiceProjectRow[];
  customers: { id: string; name: string }[];
  /** Phones: append further pages automatically (desktop keeps pagination). */
  loadMore?: LoadMoreSource<ServiceProjectRow>;
}) {
  const t = useTranslations();
  const { rows, footer: loadMoreFooter } = useMobileLoadMore(serverRows, loadMore, (row) => row.id);
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  const visibleRows = rows.filter((row) => !deletedIds.has(row.id));
  useEffect(() => {
    const removeDeleted = (event: Event) => {
      const projectId = (event as ProjectDeletedEvent).detail?.id;
      if (projectId) {
        setDeletedIds((current) => new Set(current).add(projectId));
      }
    };
    window.addEventListener(PROJECT_DELETED_EVENT, removeDeleted);
    return () => window.removeEventListener(PROJECT_DELETED_EVENT, removeDeleted);
  }, []);
  const columns: DataTableColumn<ServiceProjectRow>[] = [
    {
      key: "name",
      label: t("projects.cols.name"),
      required: true,
      width: "28%",
      wrap: true,
      render: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <ProjectTradeIcon type={row.serviceType} />
          <Link
            href={Routes.project(row.id)}
            onClick={stopRowToggle}
            className="min-w-0 flex-1 whitespace-normal break-words font-semibold text-primary-600 hover:underline"
          >
            {row.name}
          </Link>
        </div>
      ),
    },
    {
      key: "type",
      label: t("services.fields.type"),
      defaultVisible: true,
      render: (row) => (
        <span className="inline-flex items-center gap-2">
          <ProjectTradeIcon type={row.serviceType} compact />
          {serviceTypeLabel(t, row.serviceType)}
        </span>
      ),
    },
    { key: "customer", label: t("orders.cols.customer"), defaultVisible: true, wrap: true, render: (row) => <PartnerDetailLink kind="customer" partnerId={row.customerId} name={row.customerName ?? "—"} openInCurrentTab className="block w-full whitespace-normal break-words" /> },
    { key: "assets", label: "Thiết bị", defaultVisible: true, align: "right", render: (row) => row.assetCount },
    {
      key: "status",
      label: t("orders.cols.status"),
      required: true,
      width: "24%",
      render: (row) => <ProjectStatusText row={row} />,
    },
    {
      key: "actions",
      label: "",
      required: true,
      width: "64px",
      align: "right",
      render: (row) => <span onClick={stopRowToggle}><ProjectEdit project={row} customers={customers} /></span>,
    },
  ];

  return (
    <>
    <DataTableShell
      tableId="services.projects"
      rows={visibleRows}
      columns={columns}
      getRowId={(row) => row.id}
      minWidth="720px"
      renderMobileRow={({ row }) => (
        <ServiceProjectMobileRow
          row={row}
          renderActions={(actionRow) => (
            <ProjectEdit project={actionRow} customers={customers} />
          )}
        />
      )}
    />
    {loadMoreFooter}
    </>
  );
}

function ProjectStatusText({ row }: { row: ServiceProjectRow }) {
  const completed = row.status === "done";
  if (completed) {
    return (
      <span className="inline-flex items-center gap-1.5 font-semibold text-ok">
        <CheckCircle2 className="h-4 w-4" />
        Hoàn thành
      </span>
    );
  }
  if (!row.targetEndsOn) {
    return <span className="text-slate-500">Đang thực hiện</span>;
  }
  const days = projectDeadlineDays(row.targetEndsOn);
  const label = days < 0
    ? `${formatProjectDay(row.targetEndsOn)} · Quá hạn ${-days} ngày`
    : days === 0
      ? `${formatProjectDay(row.targetEndsOn)} · Hôm nay`
      : days <= 4
        ? `${formatProjectDay(row.targetEndsOn)} · Sắp đến hạn`
        : formatProjectDay(row.targetEndsOn);
  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 whitespace-normal font-semibold",
      days < 0 ? "text-er" : days <= 4 ? "text-warn" : "text-slate-500",
    )}>
      <CalendarDays className="h-4 w-4 shrink-0" />
      {label}
    </span>
  );
}

function projectDeadlineDays(value: string) {
  return calendarDayDistance(value, businessDateKey());
}

function formatProjectDay(value: string) {
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}

export function ServiceJobsTable({ rows }: { rows: ServiceJobRow[] }) {
  const t = useTranslations();
  const columns: DataTableColumn<ServiceJobRow>[] = [
    { key: "code", label: t("orders.cols.code"), required: true, render: (row) => <span className="font-mono text-xs font-semibold">{row.code}</span> },
    { key: "project", label: t("projects.cols.name"), defaultVisible: true, wrap: true, render: (row) => <Link href={Routes.project(row.projectId)} className="block whitespace-normal break-words font-medium text-primary-600 hover:underline">{row.projectName}</Link> },
    { key: "title", label: t("services.fields.job"), defaultVisible: true, render: (row) => row.title },
    { key: "type", label: t("services.fields.type"), defaultVisible: false, render: (row) => serviceTypeLabel(t, row.serviceType) },
    { key: "assignee", label: t("services.fields.assignee"), defaultVisible: true, render: (row) => row.assignedToName ?? "—" },
    { key: "schedule", label: t("services.fields.schedule"), defaultVisible: true, render: (row) => row.scheduledAt ? formatDate(row.scheduledAt) : "—" },
    {
      key: "checklist",
      label: t("services.fields.checklist"),
      defaultVisible: true,
      align: "right",
      render: (row) => `${row.checklist.filter((item) => item.completed).length}/${row.checklist.length}`,
    },
    { key: "status", label: t("orders.cols.status"), required: true, render: (row) => <ServiceJobStatusAction jobId={row.id} status={row.status} /> },
  ];

  return (
    <DataTableShell
      tableId="services.jobs"
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      minWidth="1020px"
      renderMobileRow={({ row }) => (
        <article className="space-y-3 p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold">{row.code}</p>
              <p className="mt-1 break-words text-sm font-semibold">{row.title}</p>
            </div>
            <ServiceJobStatusAction jobId={row.id} status={row.status} />
          </div>
          <Link
            href={Routes.project(row.projectId)}
            className="inline-flex min-h-11 min-w-11 max-w-full items-center break-words text-sm font-medium text-primary-600 hover:underline"
          >
            {row.projectName}
          </Link>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div><dt className="text-slate-500">{t("services.fields.type")}</dt><dd className="mt-0.5 font-medium">{serviceTypeLabel(t, row.serviceType)}</dd></div>
            <div><dt className="text-slate-500">{t("services.fields.assignee")}</dt><dd className="mt-0.5 font-medium">{row.assignedToName ?? "—"}</dd></div>
            <div><dt className="text-slate-500">{t("services.fields.schedule")}</dt><dd className="mt-0.5 font-medium">{row.scheduledAt ? formatDate(row.scheduledAt) : "—"}</dd></div>
            <div><dt className="text-slate-500">{t("services.fields.checklist")}</dt><dd className="mt-0.5 font-medium">{row.checklist.filter((item) => item.completed).length}/{row.checklist.length}</dd></div>
          </dl>
        </article>
      )}
    />
  );
}

export function WarrantyClaimsTable({ rows }: { rows: WarrantyClaimRow[] }) {
  const t = useTranslations();
  const columns: DataTableColumn<WarrantyClaimRow>[] = [
    { key: "code", label: t("orders.cols.code"), required: true, render: (row) => <span className="font-mono text-xs font-semibold">{row.code}</span> },
    { key: "project", label: t("projects.cols.name"), defaultVisible: true, render: (row) => <Link href={Routes.project(row.projectId)} className="font-medium text-primary-600 hover:underline">{row.projectName}</Link> },
    { key: "issue", label: t("services.fields.issue"), defaultVisible: true, render: (row) => row.title },
    { key: "asset", label: t("services.fields.asset"), defaultVisible: true, render: (row) => row.assetName ?? "—" },
    { key: "reported", label: t("services.fields.reportedAt"), defaultVisible: true, render: (row) => formatDate(row.reportedAt) },
    { key: "priority", label: t("services.fields.priority"), defaultVisible: false, render: (row) => t(`services.priorities.${row.priority}` as never) },
    { key: "status", label: t("orders.cols.status"), required: true, render: (row) => <WarrantyClaimStatusAction claimId={row.id} status={row.status} /> },
  ];

  return (
    <DataTableShell
      tableId="services.warranty"
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      minWidth="900px"
      renderMobileRow={({ row }) => (
        <article className="space-y-3 p-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold">{row.code}</p>
              <p className="mt-1 break-words text-sm font-semibold">{row.title}</p>
            </div>
            <WarrantyClaimStatusAction claimId={row.id} status={row.status} />
          </div>
          <Link
            href={Routes.project(row.projectId)}
            className="inline-flex min-h-11 min-w-11 max-w-full items-center break-words text-sm font-medium text-primary-600 hover:underline"
          >
            {row.projectName}
          </Link>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <div><dt className="text-slate-500">{t("services.fields.asset")}</dt><dd className="mt-0.5 font-medium">{row.assetName ?? "—"}</dd></div>
            <div><dt className="text-slate-500">{t("services.fields.reportedAt")}</dt><dd className="mt-0.5 font-medium">{formatDate(row.reportedAt)}</dd></div>
            <div><dt className="text-slate-500">{t("services.fields.priority")}</dt><dd className="mt-0.5 font-medium">{t(`services.priorities.${row.priority}` as never)}</dd></div>
          </dl>
        </article>
      )}
    />
  );
}

export function ServiceJobQuickCreate({
  projects,
  assignees,
  triggerLabel,
  triggerClassName,
  showTriggerIcon = true,
}: {
  projects: ProjectOption[];
  assignees: AssigneeOption[];
  triggerLabel?: ReactNode;
  triggerClassName?: string;
  showTriggerIcon?: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [serviceType, setServiceType] = useState(() => {
    const initial = projects[0]?.serviceType;
    return initial && initial !== "mixed" ? initial : "camera";
  });
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState("normal");
  const [assignedTo, setAssignedTo] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!projectId || !title.trim() || busy) return;
    setBusy(true);
    setError("");
    const result = await settleAction(createServiceJob({
      projectId,
      serviceType: serviceType as "camera" | "electrical" | "plumbing",
      title,
      priority: priority as "low" | "normal" | "high" | "urgent",
      assignedTo: assignedTo || null,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      description: description || undefined,
    }));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      setTitle("");
      setScheduledAt("");
      setDescription("");
      router.refresh();
    } else setError(t(result.error as never));
  }

  return (
    <>
      <Button type="button" className={triggerClassName} onClick={() => setOpen(true)}>
        {showTriggerIcon && <Plus className="h-4 w-4" />}
        {triggerLabel ?? t("services.jobs.create")}
      </Button>
      <RowPreviewModal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={t("services.jobs.create")}
        closeLabel={t("common.close")}
        size="lg"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
            <Button type="button" onClick={submit} disabled={busy || !projectId || !title.trim()} loading={busy} tx="common.save" />
          </div>
        )}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("projects.cols.name")}><Select value={projectId} onChange={(event) => {
            const nextProjectId = event.target.value;
            setProjectId(nextProjectId);
            const projectType = projects.find((project) => project.id === nextProjectId)?.serviceType;
            if (projectType && projectType !== "mixed") setServiceType(projectType);
          }} options={projects.map((project) => ({ value: project.id, label: project.name }))} /></Field>
          <Field label={t("services.fields.type")}><Select value={serviceType} onChange={(event) => setServiceType(event.target.value)} options={concreteTypeOptions(t)} /></Field>
          <Field label={t("services.fields.job")} required className="sm:col-span-2"><Input value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
          <Field label={t("services.fields.priority")}><Select value={priority} onChange={(event) => setPriority(event.target.value)} options={priorityOptions(t)} /></Field>
          <Field label={t("services.fields.assignee")}><Select value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)} options={[{ value: "", label: t("services.fields.unassigned") }, ...assignees.map((item) => ({ value: item.id, label: item.name }))]} /></Field>
          <Field label={t("services.fields.schedule")} className="sm:col-span-2"><Input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} /></Field>
          <Field label={t("services.fields.description")} className="sm:col-span-2"><Textarea value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
          {error && <Text as="p" variant="destructive" size="xs" className="sm:col-span-2" text={error} />}
        </div>
      </RowPreviewModal>
    </>
  );
}

export function WarrantyClaimQuickCreate({
  projects,
  jobs,
  assets,
  initial,
}: {
  projects: ProjectOption[];
  jobs: WarrantyJobOption[];
  assets: WarrantyAssetOption[];
  initial?: {
    id: string;
    jobId: string | null;
    assetId: string | null;
    title: string;
    description: string | null;
    priority: string;
    scheduledAt: Date | string | null;
    laborCharge: string;
    materialCharge: string;
  };
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [jobId, setJobId] = useState(initial?.jobId ?? "");
  const [assetId, setAssetId] = useState(initial?.assetId ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [priority, setPriority] = useState(initial?.priority ?? "normal");
  const [scheduledAt, setScheduledAt] = useState(initial ? toDateTimeLocal(initial.scheduledAt) : "");
  const [laborCharge, setLaborCharge] = useState<number | null>(initial ? Number(initial.laborCharge) : 0);
  const [materialCharge, setMaterialCharge] = useState<number | null>(initial ? Number(initial.materialCharge) : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const selectedAsset = assets.find((asset) => asset.id === assetId);

  async function submit() {
    if (!projectId || !title.trim() || busy) return;
    setBusy(true);
    setError("");
    const payload = {
      jobId: jobId || null,
      assetId: assetId || null,
      title,
      description: description || undefined,
      priority: priority as "low" | "normal" | "high" | "urgent",
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
    };
    const result = initial
      ? await settleAction(updateWarrantyClaim({
          ...payload,
          claimId: initial.id,
          laborCharge: laborCharge ?? 0,
          materialCharge: materialCharge ?? 0,
        }))
      : await settleAction(createWarrantyClaim({ ...payload, projectId }));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      if (!initial) {
        setTitle("");
        setDescription("");
        setScheduledAt("");
      }
      router.refresh();
    } else setError(t(result.error as never));
  }

  return (
    <>
      <Button type="button" variant={initial ? "link" : "default"} size={initial ? "sm" : "default"} className={initial ? "h-auto px-0 text-xs min-h-11 min-w-11 lg:min-h-0 lg:min-w-0" : undefined} onClick={() => setOpen(true)}>
        {initial ? t("common.edit") : <><Plus className="h-4 w-4" />{t("services.warranty.create")}</>}
      </Button>
      <RowPreviewModal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={t(initial ? "services.warranty.edit" : "services.warranty.create")}
        closeLabel={t("common.close")}
        size="lg"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
            <Button type="button" onClick={submit} disabled={busy || !projectId || !title.trim()} loading={busy} tx="common.save" />
          </div>
        )}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("projects.cols.name")}><Select value={projectId} onChange={(event) => {
            setProjectId(event.target.value);
            setJobId("");
            setAssetId("");
          }} options={projects.map((project) => ({ value: project.id, label: project.name }))} disabled={Boolean(initial)} /></Field>
          <Field label={t("services.fields.priority")}><Select value={priority} onChange={(event) => setPriority(event.target.value)} options={priorityOptions(t)} /></Field>
          <Field label={t("services.fields.job")}><Select value={jobId} onChange={(event) => setJobId(event.target.value)} options={[{ value: "", label: t("services.warranty.noJob") }, ...jobs.filter((job) => job.projectId === projectId).map((job) => ({ value: job.id, label: `${job.code} · ${job.title}` }))]} /></Field>
          <Field label={t("services.fields.asset")}><Select value={assetId} onChange={(event) => {
            const nextId = event.target.value;
            setAssetId(nextId);
            const asset = assets.find((item) => item.id === nextId);
            if (asset?.jobId) setJobId(asset.jobId);
          }} options={[{ value: "", label: t("services.warranty.noAsset") }, ...assets.filter((asset) => asset.projectId === projectId).map((asset) => ({ value: asset.id, label: `${asset.name}${asset.serialNumber ? ` · ${asset.serialNumber}` : ""}` }))]} /></Field>
          <Field label={t("services.fields.issue")} required className="sm:col-span-2"><Input value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
          <Field label={t("services.fields.schedule")} className="sm:col-span-2"><Input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} /></Field>
          <Field label={t("services.fields.description")} className="sm:col-span-2"><Textarea value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
          {selectedAsset?.warrantyEndsOn && selectedAsset.warrantyEndsOn < businessDateKey() && (
            <p role="status" className="text-sm font-medium text-amber-700 sm:col-span-2">
              {t("services.warranty.expired", { date: formatDate(selectedAsset.warrantyEndsOn) })}
            </p>
          )}
          {initial && (
            <>
              <Field label={t("services.fields.laborCharge")}><MoneyInput value={laborCharge} onChange={setLaborCharge} min={0} suffix="đ" /></Field>
              <Field label={t("services.fields.materialCharge")}><MoneyInput value={materialCharge} onChange={setMaterialCharge} min={0} suffix="đ" /></Field>
            </>
          )}
          {error && <Text as="p" variant="destructive" size="xs" className="sm:col-span-2" text={error} />}
        </div>
      </RowPreviewModal>
    </>
  );
}

export function InstalledAssetQuickCreate({
  projectId,
  serviceType,
  jobs,
  initial,
}: {
  projectId: string;
  serviceType?: string | null;
  jobs: { id: string; code: string; title: string }[];
  initial?: {
    id: string;
    jobId: string | null;
    productId: string | null;
    assetKind: string;
    name: string;
    brand: string | null;
    model: string | null;
    serialNumber: string | null;
    macAddress: string | null;
    ipAddress: string | null;
    locationLabel: string | null;
    installedAt: Date | string | null;
    customerWarrantyEndsOn: string | null;
    supplierWarrantyEndsOn: string | null;
    status: "installed" | "repair" | "replaced" | "removed";
    note: string | null;
  };
}) {
  const t = useTranslations();
  const router = useRouter();
  const { products } = useProductCatalog();
  const [open, setOpen] = useState(false);
  const [jobId, setJobId] = useState(initial?.jobId ?? "");
  const [productId, setProductId] = useState(initial?.productId ?? "");
  const [assetKind, setAssetKind] = useState(initial?.assetKind ?? "camera");
  const [name, setName] = useState(initial?.name ?? "");
  const [brand, setBrand] = useState(initial?.brand ?? "");
  const [model, setModel] = useState(initial?.model ?? "");
  const [serialNumber, setSerialNumber] = useState(initial?.serialNumber ?? "");
  const [locationLabel, setLocationLabel] = useState(initial?.locationLabel ?? "");
  const [macAddress, setMacAddress] = useState(initial?.macAddress ?? "");
  const [ipAddress, setIpAddress] = useState(initial?.ipAddress ?? "");
  const [installedAt, setInstalledAt] = useState(initial ? toDateTimeLocal(initial.installedAt) : toDateTimeLocal(new Date()));
  const [customerWarrantyEndsOn, setCustomerWarrantyEndsOn] = useState(initial?.customerWarrantyEndsOn ?? "");
  const [supplierWarrantyEndsOn, setSupplierWarrantyEndsOn] = useState(initial?.supplierWarrantyEndsOn ?? "");
  const [status, setStatus] = useState(initial?.status ?? "installed");
  const [note, setNote] = useState(initial?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!name.trim() || !assetKind.trim() || busy) return;
    setBusy(true);
    setError("");
    const payload = {
      jobId: jobId || null,
      productId: productId || null,
      assetKind,
      name,
      brand: brand || undefined,
      model: model || undefined,
      serialNumber: serialNumber || undefined,
      locationLabel: locationLabel || undefined,
      macAddress: macAddress || undefined,
      ipAddress: ipAddress || undefined,
      installedAt: installedAt ? new Date(installedAt).toISOString() : null,
      customerWarrantyEndsOn: customerWarrantyEndsOn || null,
      supplierWarrantyEndsOn: supplierWarrantyEndsOn || null,
      note: note || undefined,
    };
    const result = initial
      ? await settleAction(updateInstalledAsset({ ...payload, assetId: initial.id, status }))
      : await settleAction(createInstalledAsset({ ...payload, projectId }));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      if (!initial) {
        setName("");
        setBrand("");
        setModel("");
        setSerialNumber("");
        setLocationLabel("");
        setMacAddress("");
        setIpAddress("");
        setCustomerWarrantyEndsOn("");
        setSupplierWarrantyEndsOn("");
        setNote("");
      }
      router.refresh();
    } else setError(t(result.error as never));
  }

  if (!initial) {
    return (
      <InstalledAssetBatchCreate
        projectId={projectId}
        serviceType={serviceType}
        jobs={jobs}
      />
    );
  }

  return (
    <>
      <Button type="button" variant={initial ? "link" : "default"} size="sm" className={initial ? "h-auto px-0 text-xs min-h-11 min-w-11 lg:min-h-0 lg:min-w-0" : undefined} onClick={() => setOpen(true)}>
        {initial ? t("common.edit") : <><Plus className="h-4 w-4" />{t("services.assets.create")}</>}
      </Button>
      <RowPreviewModal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={t(initial ? "services.assets.edit" : "services.assets.create")}
        closeLabel={t("common.close")}
        size="xl"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
            <Button type="button" onClick={submit} disabled={busy || !name.trim() || !assetKind.trim()} loading={busy} tx="common.save" />
          </div>
        )}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("services.fields.job")}><SearchableSelect value={jobId} showSearch onChange={setJobId} allowClear={false} placeholder={t("services.assets.noJob")} options={[{ value: "", label: t("services.assets.noJob") }, ...jobs.map((job) => ({ value: job.id, label: `${job.code} · ${job.title}` }))]} /></Field>
          <Field label={t("services.assets.noProduct")}><SearchableSelect value={productId} showSearch onChange={(nextId) => {
            setProductId(nextId);
            const product = products.find((item) => item.id === nextId);
            if (product && !name.trim()) setName(product.name);
          }} allowClear={false} placeholder={t("services.assets.noProduct")} options={[{ value: "", label: t("services.assets.noProduct") }, ...products.map((product) => ({ value: product.id, label: `${product.brandName ? `${product.brandName} · ` : ""}${product.sku} · ${productDisplayName(product)}`, hint: product.categoryName ?? undefined }))]} /></Field>
          <Field label={t("services.fields.assetKind")} required><Input value={assetKind} onChange={(event) => setAssetKind(event.target.value)} /></Field>
          <Field label={t("services.fields.asset")} required><Input value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <Field label={t("services.fields.brand")}><Input value={brand} onChange={(event) => setBrand(event.target.value)} /></Field>
          <Field label={t("services.fields.model")}><Input value={model} onChange={(event) => setModel(event.target.value)} /></Field>
          <Field label={t("services.fields.serialNumber")}><Input value={serialNumber} onChange={(event) => setSerialNumber(event.target.value)} /></Field>
          <Field label={t("services.fields.location")}><Input value={locationLabel} onChange={(event) => setLocationLabel(event.target.value)} /></Field>
          <Field label={t("services.fields.macAddress")}><Input value={macAddress} onChange={(event) => setMacAddress(event.target.value)} /></Field>
          <Field label={t("services.fields.ipAddress")}><Input value={ipAddress} onChange={(event) => setIpAddress(event.target.value)} /></Field>
          <Field label={t("services.fields.installedAt")}><Input type="datetime-local" value={installedAt} onChange={(event) => setInstalledAt(event.target.value)} /></Field>
          <Field label={t("orders.cols.status")}><SearchableSelect value={status} showSearch onChange={(value) => setStatus(value as typeof status)} allowClear={false} placeholder={t("services.assetStatuses.installed")} options={["installed", "repair", "replaced", "removed"].map((value) => ({ value, label: t(`services.assetStatuses.${value}` as never) }))} disabled={!initial} /></Field>
          <Field label={t("services.fields.customerWarranty")}><Input type="date" value={customerWarrantyEndsOn} onChange={(event) => setCustomerWarrantyEndsOn(event.target.value)} /></Field>
          <Field label={t("services.fields.supplierWarranty")}><Input type="date" value={supplierWarrantyEndsOn} onChange={(event) => setSupplierWarrantyEndsOn(event.target.value)} /></Field>
          <Field label={t("customers.fields.note")} className="sm:col-span-2"><Textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
          {error && <Text as="p" variant="destructive" size="xs" className="sm:col-span-2" text={error} />}
        </div>
      </RowPreviewModal>
    </>
  );
}

function checklistTimestamp(): number {
  return Date.now();
}

export function ServiceChecklistEditor({
  jobId,
  checklist,
  checklistVersion = 1,
  storeId,
  scopeId,
  relayEnabled = false,
  canEdit = true,
}: {
  jobId: string;
  checklist: ServiceChecklistItem[];
  checklistVersion?: number;
  storeId?: string;
  scopeId?: string;
  relayEnabled?: boolean;
  canEdit?: boolean;
}) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [items, setItems] = useState(checklist);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [pendingEntry, setPendingEntry] = useState<ServiceChecklistQueueEntry | null>(null);
  const [saveError, setSaveError] = useState(false);
  const syncingRef = useRef(false);
  // Off: checklist edits call the server action directly, never the device queue.
  const offlineSyncEnabled = useOfflineSyncEnabled();

  // Follow server revalidation unless a queued local edit owns the checklist.
  const [syncedFrom, setSyncedFrom] = useState({ checklist, pendingEntry });
  if (syncedFrom.checklist !== checklist || syncedFrom.pendingEntry !== pendingEntry) {
    setSyncedFrom({ checklist, pendingEntry });
    if (!pendingEntry) setItems(checklist);
  }

  const flushEntry = useCallback(async (entry: ServiceChecklistQueueEntry) => {
    if (!relayEnabled || !storeId || !scopeId || !navigator.onLine || syncingRef.current || entry.failed) return;
    syncingRef.current = true;
    try {
      const submission = await submitSyncRelayEvent({
        commandType: "service.field.mutation",
        eventId: entry.eventId,
        storeId,
        deviceId: getOrCreateSyncDeviceId(),
        payload: entry.payload,
      });
      if (submission.eventId !== entry.eventId) throw new Error("SYNC_EVENT_ID_MISMATCH");

      for (let attempt = 0; attempt < 8 && navigator.onLine; attempt += 1) {
        const receipts = await fetchSyncRelayReceipts(storeId, [entry.eventId]);
        const receipt = receipts.find((item) => item.eventId === entry.eventId);
        if (receipt?.status === "accepted") {
          await removeServiceChecklistQueueEntry(scopeId, jobId);
          setPendingEntry(null);
          router.refresh();
          return;
        }
        if (receipt?.status === "rejected" || receipt?.status === "conflict") {
          const errorCode = receipt.errorCode || "SYNC_COMMAND_REJECTED";
          await markServiceChecklistQueueEntryFailed(scopeId, jobId, errorCode);
          setPendingEntry({ ...entry, failed: true, errorCode });
          return;
        }
        if (attempt < 7) await new Promise((resolve) => setTimeout(resolve, 750));
      }
    } catch (error) {
      if (error instanceof SyncRelayRequestError
        && error.statusCode >= 400
        && error.statusCode < 500
        && ![401, 408, 425, 429].includes(error.statusCode)) {
        await markServiceChecklistQueueEntryFailed(scopeId, jobId, error.message);
        setPendingEntry({ ...entry, failed: true, errorCode: error.message });
      }
    } finally {
      syncingRef.current = false;
    }
  }, [jobId, relayEnabled, router, scopeId, storeId]);

  useEffect(() => {
    if (!scopeId) return;
    let cancelled = false;
    void getServiceChecklistQueueEntry(scopeId, jobId).then((entry) => {
      if (cancelled || !entry) return;
      setPendingEntry(entry);
      setItems(entry.payload.checklist);
      if (relayEnabled && navigator.onLine) void flushEntry(entry);
    });
    return () => { cancelled = true; };
  }, [flushEntry, jobId, relayEnabled, scopeId]);

  useEffect(() => {
    if (!pendingEntry || !relayEnabled) return;
    const sync = () => { if (navigator.onLine) void flushEntry(pendingEntry); };
    window.addEventListener("online", sync);
    const interval = window.setInterval(sync, 15_000);
    sync();
    return () => {
      window.removeEventListener("online", sync);
      window.clearInterval(interval);
    };
  }, [flushEntry, pendingEntry, relayEnabled]);

  async function toggle(code: string, completed: boolean) {
    if (pendingEntry || busyCode) return;
    const previous = items;
    const next = items.map((item) => item.code === code ? { ...item, completed } : item);
    setItems(next);
    setBusyCode(code);

    if (offlineSyncEnabled && scopeId && storeId && (!navigator.onLine || relayEnabled)) {
      setSaveError(false);
      const eventId = crypto.randomUUID();
      const entry: Omit<ServiceChecklistQueueEntry, "storageId"> = {
        scopeId,
        storeId,
        jobId,
        eventId,
        savedAt: checklistTimestamp(),
        payload: {
          type: "checklist.update",
          jobId,
          clientMutationId: eventId,
          expectedVersion: checklistVersion,
          checklist: next,
        },
      };
      const saved = await saveServiceChecklistQueueEntry(entry);
      if (!saved) {
        setItems(previous);
        setSaveError(true);
        setBusyCode(null);
        return;
      }
      const persisted = { ...entry, storageId: `${scopeId}:${jobId}` };
      setPendingEntry(persisted);
      setBusyCode(null);
      if (navigator.onLine) void flushEntry(persisted);
      return;
    }

    setSaveError(false);
    // No connection and no offline queue: a thrown action call rolls back.
    const result = await settleAction(updateServiceChecklist(jobId, next).catch(() => null));
    setBusyCode(null);
    if (result?.ok) router.refresh();
    else setItems(previous);
    if (!result) setSaveError(true);
  }

  async function discardRejectedChange() {
    if (!pendingEntry?.failed || !scopeId) return;
    const confirmed = await dialog.confirm({
      title: t("services.offline.discardTitle"),
      description: t("services.offline.discardDescription"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!confirmed) return;
    await removeServiceChecklistQueueEntry(scopeId, jobId);
    setPendingEntry(null);
    setItems(checklist);
    router.refresh();
  }

  return (
    <div className="space-y-2">
      {items.map((item) => (
        <div key={item.code} className="flex items-center justify-between gap-3 border-b border-border-soft pb-2 last:border-b-0">
          <Text size="sm" className={cn(item.completed && "text-slate-400 line-through")} text={t(item.labelKey as never)} />
          <Toggle checked={item.completed} disabled={!canEdit || busyCode === item.code || pendingEntry !== null} onChange={(value) => toggle(item.code, value)} aria-label={t(item.labelKey as never)} />
        </div>
      ))}
      {pendingEntry && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Text
            size="xs"
            variant={pendingEntry.failed ? "destructive" : "muted"}
            text={t(pendingEntry.failed ? "services.offline.failed" : "services.offline.waiting")}
          />
          {pendingEntry.failed && (
            <Button type="button" variant="link" size="sm" className="h-auto px-0 text-xs" onClick={discardRejectedChange} tx="services.offline.discard" />
          )}
        </div>
      )}
      {saveError && <Text size="xs" variant="destructive" text={t("services.offline.saveFailed")} />}
    </div>
  );
}

export function ServiceJobEdit({
  job,
  projectType,
  assignees,
  orders,
}: {
  job: {
    id: string;
    serviceType: string;
    title: string;
    priority: string;
    assignedToName: string | null;
    assignedTo?: string | null;
    scheduledAt: Date | string | null;
    description: string | null;
    quoteOrderId: string | null;
    materialOrderId: string | null;
  };
  projectType: string;
  assignees: AssigneeOption[];
  orders: { id: string; code: string; status: string }[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serviceType, setServiceType] = useState(job.serviceType);
  const [title, setTitle] = useState(job.title);
  const [priority, setPriority] = useState(job.priority);
  const initialAssignee = assignees.find((item) => item.name === job.assignedToName)?.id ?? job.assignedTo ?? "";
  const [assignedTo, setAssignedTo] = useState(initialAssignee);
  const [scheduledAt, setScheduledAt] = useState(toDateTimeLocal(job.scheduledAt));
  const [description, setDescription] = useState(job.description ?? "");
  const [quoteOrderId, setQuoteOrderId] = useState(job.quoteOrderId ?? "");
  const [materialOrderId, setMaterialOrderId] = useState(job.materialOrderId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!title.trim() || busy) return;
    setBusy(true);
    setError("");
    const result = await settleAction(updateServiceJob({
      jobId: job.id,
      serviceType: serviceType as "camera" | "electrical" | "plumbing",
      title,
      priority: priority as "low" | "normal" | "high" | "urgent",
      assignedTo: assignedTo || null,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
      description: description || undefined,
      quoteOrderId: quoteOrderId || null,
      materialOrderId: materialOrderId || null,
    }));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      router.refresh();
    } else setError(t(result.error as never));
  }

  return (
    <>
      <Button type="button" variant="link" size="sm" className="h-auto px-0 text-xs min-h-11 min-w-11 lg:min-h-0 lg:min-w-0" onClick={() => setOpen(true)} tx="common.edit" />
      <RowPreviewModal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={t("services.jobs.edit")}
        closeLabel={t("common.close")}
        size="lg"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
            <Button type="button" onClick={submit} disabled={busy || !title.trim()} loading={busy} tx="common.save" />
          </div>
        )}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("services.fields.type")}><Select
            value={serviceType}
            onChange={(event) => setServiceType(event.target.value)}
            options={projectType === "mixed" ? concreteTypeOptions(t) : concreteTypeOptions(t).filter((item) => item.value === projectType)}
          /></Field>
          <Field label={t("services.fields.priority")}><Select value={priority} onChange={(event) => setPriority(event.target.value)} options={priorityOptions(t)} /></Field>
          <Field label={t("services.fields.job")} required className="sm:col-span-2"><Input value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
          <Field label={t("services.fields.assignee")}><Select value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)} options={[{ value: "", label: t("services.fields.unassigned") }, ...assignees.map((item) => ({ value: item.id, label: item.name }))]} /></Field>
          <Field label={t("services.fields.schedule")}><Input type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)} /></Field>
          <Field label={t("services.fields.description")} className="sm:col-span-2"><Textarea value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
          <Field label={t("services.fields.quote")}><Select
            value={quoteOrderId}
            onChange={(event) => setQuoteOrderId(event.target.value)}
            options={[
              { value: "", label: t("services.jobs.noQuote") },
              ...orders.filter((order) => order.status === "quote").map((order) => ({ value: order.id, label: order.code })),
            ]}
          /></Field>
          <Field label={t("services.fields.materialOrder")}><Select
            value={materialOrderId}
            onChange={(event) => setMaterialOrderId(event.target.value)}
            options={[
              { value: "", label: t("services.jobs.noMaterialOrder") },
              ...orders.filter((order) => order.status !== "quote" && order.status !== "cancelled").map((order) => ({ value: order.id, label: order.code })),
            ]}
          /></Field>
          {error && <Text as="p" variant="destructive" size="xs" className="sm:col-span-2" text={error} />}
        </div>
      </RowPreviewModal>
    </>
  );
}

export function ServiceMaterialEditor({
  jobs,
  initial,
}: {
  jobs: { id: string; code: string; title: string }[];
  initial?: {
    jobId: string;
    productId: string;
    unitName: string;
    plannedQuantity: string;
    usedQuantity: string;
    note: string | null;
  };
}) {
  const t = useTranslations();
  const router = useRouter();
  const { products } = useProductCatalog();
  const [open, setOpen] = useState(false);
  const [jobId, setJobId] = useState(initial?.jobId ?? jobs[0]?.id ?? "");
  const [productId, setProductId] = useState(initial?.productId ?? products[0]?.id ?? "");
  const [unitName, setUnitName] = useState(initial?.unitName ?? products[0]?.baseUnit ?? "");
  const [plannedQuantity, setPlannedQuantity] = useState<number | null>(initial ? Number(initial.plannedQuantity) : 0);
  const [usedQuantity, setUsedQuantity] = useState<number | null>(initial ? Number(initial.usedQuantity) : 0);
  const [note, setNote] = useState(initial?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function openEditor() {
    if (!initial && !productId && products[0]) {
      setProductId(products[0].id);
      setUnitName(products[0].baseUnit);
    }
    setOpen(true);
  }

  async function submit() {
    if (!jobId || !productId || !unitName.trim() || busy) return;
    setBusy(true);
    setError("");
    const result = await settleAction(saveServiceJobMaterial({
      jobId,
      productId,
      unitName,
      plannedQuantity: plannedQuantity ?? 0,
      usedQuantity: usedQuantity ?? 0,
      note: note || undefined,
    }));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      router.refresh();
    } else setError(t(result.error as never));
  }

  const disabled = jobs.length === 0 || products.length === 0;

  return (
    <>
      <Button
        type="button"
        variant={initial ? "link" : "outline"}
        size="sm"
        className={initial ? "h-auto px-0 text-xs min-h-11 min-w-11 lg:min-h-0 lg:min-w-0" : undefined}
        onClick={openEditor}
        disabled={disabled}
      >
        {initial ? t("common.edit") : <><Plus className="h-4 w-4" />{t("services.materials.create")}</>}
      </Button>
      <RowPreviewModal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={t(initial ? "services.materials.edit" : "services.materials.create")}
        closeLabel={t("common.close")}
        size="xl"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
            <Button type="button" onClick={submit} disabled={busy || disabled || !unitName.trim()} loading={busy} tx="common.save" />
          </div>
        )}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("services.fields.job")}><Select
            value={jobId}
            onChange={(event) => setJobId(event.target.value)}
            options={jobs.map((job) => ({ value: job.id, label: `${job.code} · ${job.title}` }))}
            disabled={Boolean(initial)}
          /></Field>
          <Field label={t("services.materials.product")}><SearchableSelect
            value={productId}
            showSearch
            allowClear={false}
            onChange={(nextId) => {
              setProductId(nextId);
              setUnitName(products.find((product) => product.id === nextId)?.baseUnit ?? "");
            }}
            options={products.map((product) => ({ value: product.id, label: `${product.brandName ? `${product.brandName} · ` : ""}${product.sku} · ${productDisplayName(product)}`, hint: product.categoryName ?? undefined }))}
            disabled={Boolean(initial)}
            placeholder={t("services.materials.product")}
          /></Field>
          <Field label={t("services.materials.unit")}><Input value={unitName} onChange={(event) => setUnitName(event.target.value)} disabled={Boolean(initial)} /></Field>
          <div className="max-sm:hidden" />
          <Field label={t("services.materials.planned")}><NumberInput value={plannedQuantity} onChange={setPlannedQuantity} min={0} decimals={4} suffix={unitName} /></Field>
          <Field label={t("services.materials.used")}><NumberInput value={usedQuantity} onChange={setUsedQuantity} min={0} decimals={4} suffix={unitName} /></Field>
          <Field label={t("customers.fields.note")} className="sm:col-span-2"><Textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
          {error && <Text as="p" variant="destructive" size="xs" className="sm:col-span-2" text={error} />}
        </div>
      </RowPreviewModal>
    </>
  );
}

export function ServiceMaterialStockSync({
  material,
  warehouses,
}: {
  material: {
    id: string;
    unitName: string;
    usedQuantity: string;
    plannedQuantity: string;
    unitMultiplier: string;
    issuedBaseQuantity: string;
    stockWarehouseId: string | null;
    reservedBaseQuantity: string;
    reservedWarehouseId: string | null;
  };
  warehouses: WarehouseOption[];
}) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [warehouseId] = useState(
    material.stockWarehouseId ?? warehouses.find((warehouse) => warehouse.isDefault)?.id ?? warehouses[0]?.id ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const multiplier = Number(material.unitMultiplier);
  const issuedQuantity = multiplier > 0 ? Number(material.issuedBaseQuantity) / multiplier : 0;
  const isSynced = multiplier > 0
    && Math.abs(Number(material.usedQuantity) * multiplier - Number(material.issuedBaseQuantity)) < 0.0001;

  async function submit() {
    if (!warehouseId || busy) return;
    setBusy(true);
    setError("");
    const result = await settleAction(syncServiceJobMaterialStock({ materialId: material.id, warehouseId }));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      router.refresh();
    } else setError(t(result.error as never));
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <Text
          size="xs"
          variant={isSynced ? "muted" : "destructive"}
          text={t("services.materials.issued", { quantity: Number(issuedQuantity.toFixed(4)), unit: material.unitName })}
        />
        {!isSynced && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(true)}
            disabled={warehouses.length === 0 || multiplier <= 0}
            tx="services.materials.syncStock"
          />
        )}
      </div>
      <RowPreviewModal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={t("services.materials.syncStockTitle")}
        closeLabel={t("common.close")}
        size="md"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
            <Button type="button" onClick={submit} disabled={busy || !warehouseId} loading={busy} tx="services.materials.syncStock" />
          </div>
        )}
      >
        <div className="space-y-3">
          <Text as="p" size="sm" text={t("services.materials.syncStockHint", {
            used: Number(material.usedQuantity),
            issued: Number(issuedQuantity.toFixed(4)),
            unit: material.unitName,
          })} />
          {error && <Text as="p" variant="destructive" size="xs" text={error} />}
        </div>
      </RowPreviewModal>
    </>
  );
}

export function ServiceMaterialReservation({
  material,
  warehouses,
  jobClosed = false,
}: {
  material: {
    id: string;
    unitName: string;
    plannedQuantity: string;
    usedQuantity: string;
    unitMultiplier: string;
    reservedBaseQuantity: string;
    reservedWarehouseId: string | null;
  };
  warehouses: WarehouseOption[];
  jobClosed?: boolean;
}) {
  const dialog = useConfirmDialog();
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [warehouseId] = useState(material.reservedWarehouseId ?? warehouses.find((warehouse) => warehouse.isDefault)?.id ?? warehouses[0]?.id ?? "");
  const [quantity, setQuantity] = useState<number | null>(Math.max(0, Number(material.plannedQuantity) - Number(material.usedQuantity)));
  const multiplier = Number(material.unitMultiplier);
  const reservedQuantity = multiplier > 0 ? Number(material.reservedBaseQuantity) / multiplier : 0;
  const remainingQuantity = Math.max(0, Number(material.plannedQuantity) - Number(material.usedQuantity) - reservedQuantity);

  async function reserve() {
    if (!warehouseId || !quantity || busy) return;
    setBusy(true);
    const result = await settleAction(reserveServiceJobMaterial({ materialId: material.id, warehouseId, quantity }));
    setBusy(false);
    if (result.ok) { setOpen(false); router.refresh(); } else await dialog.alert({ description: t(result.error as never), variant: "warning" });
  }

  async function release() {
    if (busy) return;
    setBusy(true);
    const result = await settleAction(releaseServiceJobMaterialReservations(material.id));
    setBusy(false);
    if (result.ok) router.refresh();
    else await dialog.alert({ description: t(result.error as never), variant: "warning" });
  }

  if (reservedQuantity > 0) {
    return (
      <div className="flex items-center gap-2">
        <Text size="xs" variant="muted" text={t("services.materials.reserved", { quantity: Number(reservedQuantity.toFixed(4)), unit: material.unitName })} />
        <Button type="button" variant="ghost" size="sm" onClick={release} disabled={busy} loading={busy} tx="services.materials.releaseReservation" />
      </div>
    );
  }
  if (jobClosed || remainingQuantity <= 0 || warehouses.length === 0 || multiplier <= 0) return null;
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} tx="services.materials.reserveStock" />
      <RowPreviewModal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={t("services.materials.reserveStockTitle")}
        closeLabel={t("common.close")}
        size="md"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
            <Button type="button" onClick={reserve} disabled={busy || !warehouseId || !quantity} loading={busy} tx="services.materials.reserveStock" />
          </div>
        )}
      >
        <div className="space-y-3">
          <Field label={t("services.materials.reserveQuantity")}><NumberInput value={quantity} onChange={setQuantity} min={0} max={remainingQuantity} decimals={4} suffix={material.unitName} /></Field>
          <Text as="p" size="sm" text={t("services.materials.reserveHint", { quantity: Number(remainingQuantity.toFixed(4)), unit: material.unitName })} />
        </div>
      </RowPreviewModal>
    </>
  );
}

export function ServiceCostEditor({
  projectId,
  jobs,
  staff,
  initial,
}: {
  projectId: string;
  jobs: ServiceCostJobOption[];
  staff: ServiceCostStaffOption[];
  initial?: {
    id: string;
    jobId: string | null;
    type: string;
    description: string;
    quantity: string;
    unitCost: string;
    staffId: string | null;
    incurredOn: string;
    note: string | null;
  };
}) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState(initial?.type ?? "labor");
  const [jobId, setJobId] = useState(initial?.jobId ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [quantity, setQuantity] = useState<number | null>(initial ? Number(initial.quantity) : 1);
  const [unitCost, setUnitCost] = useState<number | null>(initial ? Number(initial.unitCost) : 0);
  const [staffId, setStaffId] = useState(initial?.staffId ?? "");
  const [incurredOn, setIncurredOn] = useState(initial?.incurredOn ?? businessDateKey());
  const [note, setNote] = useState(initial?.note ?? "");

  async function submit() {
    if (!description.trim() || quantity == null || unitCost == null || busy) return;
    setBusy(true);
    const result = await settleAction(saveServiceCostEntry({
      id: initial?.id ?? null,
      projectId,
      jobId: jobId || null,
      type: type as "labor" | "subcontractor" | "transport" | "other",
      description,
      quantity,
      unitCost,
      staffId: staffId || null,
      incurredOn,
      note,
    }));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      router.refresh();
    } else await dialog.alert({ description: t(result.error as never), variant: "warning" });
  }

  async function remove() {
    if (!initial || busy) return;
    const confirmed = await dialog.confirm({
      title: t("services.costs.delete"),
      description: t("services.costs.deleteConfirm"),
      confirmLabel: t("common.delete"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setBusy(true);
    const result = await settleAction(deleteServiceCostEntry(initial.id));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      router.refresh();
    } else await dialog.alert({ description: t(result.error as never), variant: "warning" });
  }

  return (
    <>
      <Button type="button" variant={initial ? "ghost" : "default"} size="sm" onClick={() => setOpen(true)} tx={initial ? "common.edit" : "services.costs.create"} />
      <RowPreviewModal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={t(initial ? "services.costs.edit" : "services.costs.create")}
        closeLabel={t("common.close")}
        size="md"
        footer={(
          <div className="flex items-center justify-between gap-2">
            {initial ? <Button type="button" variant="ghost" onClick={remove} disabled={busy} tx="services.costs.delete" /> : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
              <Button type="button" onClick={submit} disabled={busy || !description.trim() || quantity == null || unitCost == null} loading={busy} tx="common.save" />
            </div>
          </div>
        )}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("services.costs.type")}><Select value={type} onChange={(event) => setType(event.target.value)} options={["labor", "subcontractor", "transport", "other"].map((value) => ({ value, label: t(`services.costs.${value}` as never) }))} /></Field>
          <Field label={t("services.fields.job")}><Select value={jobId} onChange={(event) => setJobId(event.target.value)} options={[{ value: "", label: t("services.assets.noJob") }, ...jobs.map((job) => ({ value: job.id, label: `${job.code} · ${job.title}` }))]} /></Field>
          <Field label={t("services.costs.description")} required className="sm:col-span-2"><Input value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
          <Field label={t("services.costs.quantity")}><NumberInput value={quantity} onChange={setQuantity} min={0} decimals={4} /></Field>
          <Field label={t("services.costs.unitCost")}><MoneyInput value={unitCost} onChange={setUnitCost} min={0} suffix="đ" /></Field>
          <Field label={t("services.costs.staff")}><Select value={staffId} onChange={(event) => setStaffId(event.target.value)} options={[{ value: "", label: t("services.fields.unassigned") }, ...staff.map((person) => ({ value: person.id, label: person.name }))]} /></Field>
          <Field label={t("services.costs.incurredOn")}><Input type="date" value={incurredOn} onChange={(event) => setIncurredOn(event.target.value)} /></Field>
          <Field label={t("customers.fields.note")} className="sm:col-span-2"><Textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
        </div>
      </RowPreviewModal>
    </>
  );
}

export function ServiceHandoverEditor({
  projectId,
  jobs,
  initial,
}: {
  projectId: string;
  jobs: HandoverJobOption[];
  initial?: {
    id: string;
    jobId: string | null;
    type: string;
    title: string;
    content: string | null;
    photoUrls: string[];
    signedBy: string | null;
    signedAt: string | null;
    status: string;
  };
}) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState(initial?.type ?? "handover");
  const [jobId, setJobId] = useState(initial?.jobId ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [photoUrls, setPhotoUrls] = useState(initial?.photoUrls.join("\n") ?? "");
  const [signedBy, setSignedBy] = useState(initial?.signedBy ?? "");
  const [signedAt, setSignedAt] = useState(initial?.signedAt ?? "");
  const [status, setStatus] = useState(initial?.status ?? "draft");

  async function submit() {
    if (!title.trim() || busy) return;
    setBusy(true);
    const result = await settleAction(saveServiceHandoverDocument({
      id: initial?.id ?? null,
      projectId,
      jobId: jobId || null,
      type: type as "survey" | "acceptance" | "handover",
      title,
      content,
      photoUrls: photoUrls.split(/\n|,/).map((url) => url.trim()).filter(Boolean),
      signedBy,
      signedAt: signedAt || null,
      status: status as "draft" | "signed",
    }));
    setBusy(false);
    if (result.ok) { setOpen(false); router.refresh(); } else await dialog.alert({ description: t(result.error as never), variant: "warning" });
  }

  async function remove() {
    if (!initial || busy) return;
    const confirmed = await dialog.confirm({ title: t("services.documents.delete"), description: t("services.documents.deleteConfirm"), confirmLabel: t("common.delete"), variant: "destructive" });
    if (!confirmed) return;
    setBusy(true);
    const result = await settleAction(deleteServiceHandoverDocument(initial.id));
    setBusy(false);
    if (result.ok) { setOpen(false); router.refresh(); } else await dialog.alert({ description: t(result.error as never), variant: "warning" });
  }

  return (
    <>
      <Button type="button" variant={initial ? "ghost" : "default"} size="sm" onClick={() => setOpen(true)} tx={initial ? "common.edit" : "services.documents.create"} />
      <RowPreviewModal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={t(initial ? "services.documents.edit" : "services.documents.create")}
        closeLabel={t("common.close")}
        size="lg"
        footer={(
          <div className="flex items-center justify-between gap-2">
            {initial ? <Button type="button" variant="ghost" onClick={remove} disabled={busy} tx="services.documents.delete" /> : <span />}
            <div className="flex gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" /><Button type="button" onClick={submit} disabled={busy || !title.trim()} loading={busy} tx="common.save" /></div>
          </div>
        )}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("services.fields.type")}><Select value={type} onChange={(event) => setType(event.target.value)} options={["survey", "acceptance", "handover"].map((value) => ({ value, label: t(`services.documents.${value}` as never) }))} /></Field>
          <Field label={t("services.fields.job")}><Select value={jobId} onChange={(event) => setJobId(event.target.value)} options={[{ value: "", label: t("services.assets.noJob") }, ...jobs.map((job) => ({ value: job.id, label: `${job.code} · ${job.title}` }))]} /></Field>
          <Field label={t("services.documents.titleField")} required className="sm:col-span-2"><Input value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
          <Field label={t("services.documents.content")} className="sm:col-span-2"><Textarea value={content} onChange={(event) => setContent(event.target.value)} className="min-h-28" /></Field>
          <Field label={t("services.documents.photoUrls")} className="sm:col-span-2"><Textarea value={photoUrls} onChange={(event) => setPhotoUrls(event.target.value)} className="min-h-20" /></Field>
          <Field label={t("services.documents.signedBy")}><Input value={signedBy} onChange={(event) => {
            const name = event.target.value;
            setSignedBy(name);
            // Same rule as the iPhone app: a named signer means the document is signed.
            setStatus(name.trim() ? "signed" : "draft");
            if (name.trim() && !signedAt) setSignedAt(businessDateKey());
          }} /></Field>
          <Field label={t("services.documents.signedAt")}><Input type="date" value={signedAt} onChange={(event) => setSignedAt(event.target.value)} /></Field>
          <Field label={t("orders.cols.status")}><Select value={status} onChange={(event) => setStatus(event.target.value)} options={["draft", "signed"].map((value) => ({ value, label: t(`services.documents.status.${value}` as never) }))} /></Field>
        </div>
      </RowPreviewModal>
    </>
  );
}

export function ServiceMaintenanceEditor({
  projectId,
  projectServiceType,
  assets,
  staff,
  initial,
}: {
  projectId: string;
  projectServiceType: string | null;
  assets: MaintenanceAssetOption[];
  staff: MaintenanceStaffOption[];
  initial?: {
    id: string;
    assetId: string | null;
    serviceType: string;
    title: string;
    intervalDays: number;
    nextDueOn: string;
    assignedTo: string | null;
    isActive: boolean;
    note: string | null;
  };
}) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [assetId, setAssetId] = useState(initial?.assetId ?? "");
  const [serviceType, setServiceType] = useState(
    initial?.serviceType
      ?? (projectServiceType && projectServiceType !== "mixed" ? projectServiceType : ""),
  );
  const [title, setTitle] = useState(initial?.title ?? "");
  const [intervalDays, setIntervalDays] = useState<number | null>(initial?.intervalDays ?? 90);
  const [nextDueOn, setNextDueOn] = useState(initial?.nextDueOn ?? businessDateKey());
  const [assignedTo, setAssignedTo] = useState(initial?.assignedTo ?? "");
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [note, setNote] = useState(initial?.note ?? "");

  async function submit() {
    if (!title.trim() || !intervalDays || !serviceType || busy) return;
    setBusy(true);
    const result = await settleAction(saveServiceMaintenancePlan({ id: initial?.id ?? null, projectId, assetId: assetId || null, serviceType: serviceType as "camera" | "electrical" | "plumbing", title, intervalDays, nextDueOn, assignedTo: assignedTo || null, isActive, note }));
    setBusy(false);
    if (result.ok) { setOpen(false); router.refresh(); } else await dialog.alert({ description: t(result.error as never), variant: "warning" });
  }
  async function remove() {
    if (!initial || busy) return;
    const confirmed = await dialog.confirm({ title: t("services.maintenance.delete"), description: t("services.maintenance.deleteConfirm"), confirmLabel: t("common.delete"), variant: "destructive" });
    if (!confirmed) return;
    setBusy(true);
    const result = await settleAction(deleteServiceMaintenancePlan(initial.id));
    setBusy(false);
    if (result.ok) { setOpen(false); router.refresh(); } else await dialog.alert({ description: t(result.error as never), variant: "warning" });
  }
  return (
    <>
      <div className="flex items-center gap-2">
        <Button type="button" variant={initial ? "ghost" : "default"} size="sm" onClick={() => setOpen(true)} tx={initial ? "common.edit" : "services.maintenance.create"} />
      </div>
      <RowPreviewModal open={open} onClose={() => !busy && setOpen(false)} title={t(initial ? "services.maintenance.edit" : "services.maintenance.create")} closeLabel={t("common.close")} size="md" footer={(
        <div className="flex items-center justify-between gap-2">
          {initial ? <Button type="button" variant="ghost" onClick={remove} disabled={busy} tx="services.maintenance.delete" /> : <span />}
          <div className="flex gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" /><Button type="button" onClick={submit} disabled={busy || !title.trim() || !intervalDays || !serviceType} loading={busy} tx="common.save" /></div>
        </div>
      )}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("services.fields.assets")}><Select value={assetId} onChange={(event) => setAssetId(event.target.value)} options={[{ value: "", label: t("services.maintenance.wholeProject") }, ...assets.map((asset) => ({ value: asset.id, label: `${asset.name}${asset.serialNumber ? ` · ${asset.serialNumber}` : ""}` }))]} /></Field>
          <Field label={t("services.fields.assignee")}><Select value={assignedTo} onChange={(event) => setAssignedTo(event.target.value)} options={[{ value: "", label: t("services.fields.unassigned") }, ...staff.map((person) => ({ value: person.id, label: person.name }))]} /></Field>
          <Field label={t("services.fields.type")}><Select value={serviceType} onChange={(event) => setServiceType(event.target.value)} options={[{ value: "", label: t("services.fields.type") }, ...concreteTypeOptions(t).filter((option) => projectServiceType === "mixed" || option.value === projectServiceType)]} /></Field>
          <Field label={t("services.maintenance.titleField")} required className="sm:col-span-2"><Input value={title} onChange={(event) => setTitle(event.target.value)} /></Field>
          <Field label={t("services.maintenance.interval")}><NumberInput value={intervalDays} onChange={setIntervalDays} min={1} decimals={0} suffix={t("services.maintenance.days")} /></Field>
          <Field label={t("services.maintenance.nextDueOn")}><Input type="date" value={nextDueOn} onChange={(event) => setNextDueOn(event.target.value)} /></Field>
          <Field label={t("orders.cols.status")}><Select value={isActive ? "active" : "paused"} onChange={(event) => setIsActive(event.target.value === "active")} options={[{ value: "active", label: t("services.maintenance.active") }, { value: "paused", label: t("services.maintenance.paused") }]} /></Field>
          <Field label={t("customers.fields.note")} className="sm:col-span-2"><Textarea value={note} onChange={(event) => setNote(event.target.value)} /></Field>
        </div>
      </RowPreviewModal>
    </>
  );
}

export function ServiceJobStatusAction({ jobId, status }: { jobId: string; status: ServiceJobStatus }) {
  const t = useTranslations();
  const router = useRouter();
  const [value, setValue] = useState<ServiceJobStatus>(status);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (value === status) return;
    setBusy(true);
    setError("");
    const result = await settleAction(transitionServiceJob({ jobId, status: value, note: note || undefined }));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      setNote("");
      router.refresh();
    } else {
      setError(t(result.error as never));
      setValue(status);
    }
  }

  return (
    <span onClick={stopRowToggle} className="inline-flex items-center gap-1.5">
      <Select
        size="sm"
        value={value}
        onChange={(event) => setValue(event.target.value as ServiceJobStatus)}
        options={jobStatusOptions(t).filter((option) => canTransitionServiceJob(status, option.value as ServiceJobStatus))}
      />
      {value !== status && <Button type="button" size="sm" onClick={() => setOpen(true)} tx="common.save" />}
      <RowPreviewModal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={t("services.jobs.updateStatus")}
        subtitle={`${t(`services.jobStatuses.${status}` as never)} → ${t(`services.jobStatuses.${value}` as never)}`}
        closeLabel={t("common.close")}
        size="md"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
            <Button type="button" onClick={save} loading={busy} disabled={busy} tx="common.save" />
          </div>
        )}
      >
        <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("services.fields.statusNote")} />
        {error && <Text as="p" variant="destructive" size="xs" className="mt-3" text={error} />}
      </RowPreviewModal>
    </span>
  );
}

export function WarrantyClaimStatusAction({
  claimId,
  status,
  diagnosis: initialDiagnosis = "",
  resolution: initialResolution = "",
}: {
  claimId: string;
  status: WarrantyClaimStatus;
  diagnosis?: string | null;
  resolution?: string | null;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [value, setValue] = useState<WarrantyClaimStatus>(status);
  const [open, setOpen] = useState(false);
  const [diagnosis, setDiagnosis] = useState(initialDiagnosis ?? "");
  const [resolution, setResolution] = useState(initialResolution ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    if (value === status) return;
    setBusy(true);
    setError("");
    const result = await settleAction(transitionWarrantyClaim({
      claimId,
      status: value,
      diagnosis: diagnosis || undefined,
      resolution: resolution || undefined,
    }));
    setBusy(false);
    if (result.ok) {
      setOpen(false);
      router.refresh();
    } else {
      setError(t(result.error as never));
      setValue(status);
    }
  }

  return (
    <span onClick={stopRowToggle} className="inline-flex items-center gap-1.5">
      <Select
        size="sm"
        value={value}
        onChange={(event) => setValue(event.target.value as WarrantyClaimStatus)}
        options={claimStatusOptions(t).filter((option) => canTransitionWarrantyClaim(status, option.value as WarrantyClaimStatus))}
      />
      {value !== status && <Button type="button" size="sm" onClick={() => setOpen(true)} tx="common.save" />}
      <RowPreviewModal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={t("services.warranty.updateStatus")}
        subtitle={`${t(`services.claimStatuses.${status}` as never)} → ${t(`services.claimStatuses.${value}` as never)}`}
        closeLabel={t("common.close")}
        size="lg"
        footer={(
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} tx="common.cancel" />
            <Button type="button" onClick={save} loading={busy} disabled={busy} tx="common.save" />
          </div>
        )}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Textarea value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} placeholder={t("services.fields.diagnosis")} />
          <Textarea value={resolution} onChange={(event) => setResolution(event.target.value)} placeholder={t("services.fields.resolution")} />
          {error && <Text as="p" variant="destructive" size="xs" className="sm:col-span-2" text={error} />}
        </div>
      </RowPreviewModal>
    </span>
  );
}

function serviceTypeLabel(t: ReturnType<typeof useTranslations>, type: string | null) {
  return type ? t(`services.types.${type}` as never) : "—";
}

function concreteTypeOptions(t: ReturnType<typeof useTranslations>) {
  return ["camera", "electrical", "plumbing"].map((value) => ({ value, label: t(`services.types.${value}` as never) }));
}

function priorityOptions(t: ReturnType<typeof useTranslations>) {
  return ["low", "normal", "high", "urgent"].map((value) => ({ value, label: t(`services.priorities.${value}` as never) }));
}

function jobStatusOptions(t: ReturnType<typeof useTranslations>) {
  return ["new", "scheduled", "in_progress", "waiting_materials", "waiting_customer", "completed", "warranty", "cancelled"].map((value) => ({ value, label: t(`services.jobStatuses.${value}` as never) }));
}

function claimStatusOptions(t: ReturnType<typeof useTranslations>) {
  return ["new", "scheduled", "in_progress", "waiting_materials", "waiting_supplier", "resolved", "closed", "void"].map((value) => ({ value, label: t(`services.claimStatuses.${value}` as never) }));
}

function toDateTimeLocal(value: Date | string | null) {
  if (!value) return "";
  const date = new Date(value);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}
