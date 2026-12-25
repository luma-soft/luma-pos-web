"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/input";
import { useModalLayer } from "@/components/ui/use-modal-layer";

type RequestRow = {
  id: string;
  code: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string | null;
  contactName: string;
  contactPhone: string | null;
  priority: string;
  status: string;
  submittedAt: Date | null;
  respondedAt: Date | null;
  resolvedAt: Date | null;
  responseDueAt: Date | null;
  resolutionDueAt: Date | null;
  linkedJobId: string | null;
  linkedJobCode: string | null;
  internalNote: string | null;
  attachmentCount: number;
  responseOverdue: boolean;
  resolutionOverdue: boolean;
  attachments: {
    id: string;
    requestId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    width: number | null;
    height: number | null;
    sha256: string;
  }[];
};

// The steps the backend accepts from each status.
const nextStatuses: Record<string, readonly string[]> = {
  new: ["triaged", "void"],
  triaged: ["scheduled", "void"],
  scheduled: ["in_progress", "void"],
  in_progress: ["resolved", "void"],
  resolved: ["closed", "in_progress"],
};
const jobRequiredStatuses = ["scheduled", "in_progress", "resolved", "closed"];

export function CustomerRequestsManager({
  rows,
  jobs,
  linkProjectId,
}: {
  rows: RequestRow[];
  jobs: { id: string; projectId: string; code: string; title: string }[];
  /** On a project's own page: offers a request link to send that customer. */
  linkProjectId?: string;
}) {
  const t = useTranslations("services.requests");
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((row) => row.id === selectedId) ?? null;
  const detailDialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({ open: selected !== null, onEscape: () => setSelectedId(null), elementRef: detailDialogRef });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);

  async function createLink() {
    if (!linkProjectId || linkBusy) return;
    setLinkBusy(true);
    setError("");
    try {
      const response = await fetch("/api/mobile/services/customer-requests/links", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId: linkProjectId }),
      });
      const body = await response.json() as { data?: { url?: string } };
      if (!response.ok || !body.data?.url) throw new Error("LINK_FAILED");
      setLink(body.data.url);
      setCopied(await navigator.clipboard.writeText(body.data.url).then(() => true, () => false));
    } catch {
      setError(t("linkFailed"));
    } finally {
      setLinkBusy(false);
    }
  }

  async function update(id: string, body: Record<string, unknown>) {
    setBusy(true);
    setError("");
    const response = await fetch(`/api/mobile/services/customer-requests/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (!response.ok) {
      setError(t("updateFailed"));
      return;
    }
    setSelectedId(null);
    router.refresh();
  }

  async function openAttachment(requestId: string, attachmentId: string) {
    const response = await fetch(`/api/mobile/services/customer-requests/${requestId}/attachments/${attachmentId}`);
    const body = await response.json() as { data?: { url?: string } };
    if (response.ok && body.data?.url) window.open(body.data.url, "_blank", "noopener,noreferrer");
    else setError(t("openEvidenceFailed"));
  }

  return (
    <section className="space-y-4 rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">{t("title")}</h2>
          <p className="text-sm text-slate-500">{t("subtitle")}</p>
        </div>
        {linkProjectId && (
          <Button size="sm" variant="outline" onClick={createLink} disabled={linkBusy} loading={linkBusy}>{t("createLink")}</Button>
        )}
      </div>
      {link && (
        <div role="status" className="space-y-1 rounded-xl bg-surface-2 p-3 text-sm">
          <p className="font-semibold">{t(copied ? "linkCopied" : "linkReady")}</p>
          <p className="select-all break-all text-slate-600">{link}</p>
        </div>
      )}
      {!selected && error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
      {rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-slate-500">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-border-soft">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1 basis-60">
                <p className="truncate font-semibold">{row.title}</p>
                <p className="mt-1 text-xs text-slate-500">{row.code} · {row.contactName}{row.linkedJobCode ? ` · ${row.linkedJobCode}` : ""}</p>
                {!linkProjectId && <p className="mt-1 text-xs text-slate-500">{row.projectName}</p>}
                {(row.responseOverdue || row.resolutionOverdue) && (
                  <p className="mt-1 text-xs font-bold text-red-600">{t(row.responseOverdue ? "responseLate" : "resolutionLate")}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded-full bg-surface-2 px-2 py-1 text-[11px] font-bold text-slate-600">{t(`statuses.${row.status}` as never)}</span>
                <Button size="sm" variant="outline" className="min-h-11 lg:min-h-0" onClick={() => { setError(""); setSelectedId(row.id); setNote(row.internalNote ?? ""); }}>{t("details")}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/45 p-4" onMouseDown={() => setSelectedId(null)}>
          <div ref={detailDialogRef} role="dialog" aria-modal="true" className="w-full max-w-2xl rounded-2xl bg-surface p-5 shadow-xl" onMouseDown={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div><p className="font-mono text-xs text-slate-500">{selected.code}</p><h3 className="text-lg font-bold">{selected.title}</h3><p className="mt-1 text-sm text-slate-600">{selected.description}</p></div>
              <Button size="sm" variant="ghost" onClick={() => setSelectedId(null)}>{t("close")}</Button>
            </div>
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-slate-500">{t("contact")}</dt><dd className="font-semibold">{selected.contactName} · {selected.contactPhone ?? "—"}</dd></div>
              <div><dt className="text-xs text-slate-500">{t("evidence")}</dt><dd className="font-semibold">{t("privateFiles", { count: selected.attachmentCount })}</dd></div>
            </dl>
            {selected.attachments.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {selected.attachments.map((attachment) => (
                  <Button key={attachment.id} size="sm" variant="outline" onClick={() => openAttachment(selected.id, attachment.id)}>
                    {attachment.fileName} · {Math.ceil(attachment.sizeBytes / 1024)} KB
                  </Button>
                ))}
              </div>
            )}
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label={t("linkedWorkOrder")}>
                <Select
                  className="w-full"
                  value={selected.linkedJobId ?? ""}
                  onChange={(event) => update(selected.id, { linkedJobId: event.target.value || null })}
                  options={[
                    ...(["scheduled", "in_progress", "resolved", "closed"].includes(selected.status)
                      ? []
                      : [{ value: "", label: t("notLinked") }]),
                    ...jobs.filter((job) => job.projectId === selected.projectId).map((job) => ({ value: job.id, label: `${job.code} · ${job.title}` })),
                  ]}
                />
              </Field>
              <Field label={t("status")}>
                <Select
                  className="w-full"
                  value={selected.status}
                  onChange={(event) => update(selected.id, { status: event.target.value })}
                  options={[selected.status, ...(nextStatuses[selected.status] ?? [])]
                    .filter((status) => status === selected.status || selected.linkedJobId || !jobRequiredStatuses.includes(status))
                    .map((status) => ({ value: status, label: t(`statuses.${status}` as never) }))}
                />
              </Field>
            </div>
            <label className="mt-4 block text-xs font-semibold text-slate-500">{t("internalNote")}
              <Textarea value={note} onChange={(event) => setNote(event.target.value)} rows={4} className="mt-1" />
            </label>
            {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
            <div className="mt-4 flex justify-end"><Button disabled={busy} onClick={() => update(selected.id, { internalNote: note || null })}>{busy ? t("saving") : t("saveNote")}</Button></div>
          </div>
        </div>
      )}
    </section>
  );
}
