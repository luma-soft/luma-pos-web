"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Pencil, X } from "lucide-react";
import { updateDocumentQuickInfo, type QuickEditDocumentKind } from "@/lib/actions/document-quick-edit";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { toLocalDateTimeValue } from "@/components/document-time-field";
import { Button } from "@/components/ui/button";
import { modalActionSizeClassName } from "@/components/ui/button-variants";
import { DateInput } from "@/components/ui/date-input";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { cn, formatDate } from "@/lib/utils";

type Mode = "date" | "note";

function QuickEditDialog({
  kind,
  id,
  mode,
  initialDate,
  initialNote,
  onClose,
  onSaved,
}: {
  kind: QuickEditDocumentKind;
  id: string;
  mode: Mode;
  initialDate?: Date | string;
  initialNote?: string | null;
  onClose: () => void;
  /** Called after a save; lets client-fetched views reload their own data. */
  onSaved?: () => void;
}) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [dateValue, setDateValue] = useState(() => (initialDate ? toLocalDateTimeValue(new Date(initialDate)) : ""));
  const [noteValue, setNoteValue] = useState(initialNote ?? "");
  const close = () => { if (!busy) onClose(); };
  useModalLayer({ open: true, onEscape: close, elementRef: ref });

  async function save() {
    if (busy) return;
    if (mode === "date" && !dateValue) return;
    setBusy(true);
    const result = await updateDocumentQuickInfo(
      mode === "date"
        ? { kind, id, documentTime: new Date(dateValue).toISOString() }
        : { kind, id, note: noteValue },
    );
    setBusy(false);
    if (!result.ok) {
      await dialog.alert({ description: t(result.error as never), variant: "destructive" });
      return;
    }
    onClose();
    onSaved?.();
    router.refresh();
  }

  const title = mode === "date" ? t("documentQuickEdit.dateTitle") : t("documentQuickEdit.noteTitle");
  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-[2px]"
      onMouseDown={close}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-quick-edit-title"
        className="w-full max-w-md rounded-card border border-border bg-surface text-left shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border-soft px-4 py-3">
          <h2 id="document-quick-edit-title" className="font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            className="grid h-11 w-11 place-items-center rounded-lg text-slate-400 hover:bg-surface-2 lg:h-9 lg:w-9"
            aria-label={t("common.close")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <form
          className="space-y-2 p-4"
          onSubmit={(event) => { event.preventDefault(); void save(); }}
        >
          {mode === "date" ? (
            <>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200" htmlFor="document-quick-edit-date">
                {t("documentQuickEdit.dateLabel")}
              </label>
              <DateInput
                id="document-quick-edit-date"
                type="datetime-local"
                value={dateValue}
                max={toLocalDateTimeValue(new Date())}
                required
                aria-label={t("documentQuickEdit.dateLabel")}
                onChange={(event) => setDateValue(event.target.value)}
                className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              />
              <p className="text-xs text-slate-500">{t("documentQuickEdit.dateHint")}</p>
            </>
          ) : (
            <>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200" htmlFor="document-quick-edit-note">
                {t("documentQuickEdit.noteLabel")}
              </label>
              <textarea
                id="document-quick-edit-note"
                autoFocus
                value={noteValue}
                onChange={(event) => setNoteValue(event.target.value)}
                maxLength={2000}
                rows={5}
                placeholder={t("documentQuickEdit.notePlaceholder")}
                className="min-h-11 w-full resize-y rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-500/20"
              />
            </>
          )}
        </form>
        <div className="flex justify-end gap-2 border-t border-border-soft px-4 py-3">
          <Button type="button" variant="outline" size="sm" className={modalActionSizeClassName} onClick={close} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button type="button" size="sm" className={modalActionSizeClassName} onClick={() => void save()} disabled={busy || (mode === "date" && !dateValue)}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("common.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PencilButton({ label, onClick, className }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "inline-grid h-11 w-11 shrink-0 place-items-center rounded-md text-slate-400 transition-colors hover:bg-surface-2 hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 lg:h-7 lg:w-7",
        className,
      )}
    >
      <Pencil className="h-3.5 w-3.5" />
    </button>
  );
}

/** Document date with an inline pencil that opens the quick date editor. */
export function QuickEditDate({
  kind,
  id,
  value,
  editable = true,
  className,
  onSaved,
}: {
  onSaved?: () => void;
  kind: QuickEditDocumentKind;
  id: string;
  value: Date | string;
  editable?: boolean;
  className?: string;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      <span>{formatDate(value)}</span>
      {editable && <PencilButton label={t("documentQuickEdit.editDate")} onClick={() => setOpen(true)} />}
      {open && <QuickEditDialog kind={kind} id={id} mode="date" initialDate={value} onClose={() => setOpen(false)} onSaved={onSaved} />}
    </span>
  );
}

/** Pencil alone that opens the quick date editor, for layouts that format the date themselves. */
export function QuickEditDateButton({
  kind,
  id,
  value,
  className,
  onSaved,
}: {
  onSaved?: () => void;
  kind: QuickEditDocumentKind;
  id: string;
  value: Date | string;
  className?: string;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PencilButton label={t("documentQuickEdit.editDate")} onClick={() => setOpen(true)} className={className} />
      {open && <QuickEditDialog kind={kind} id={id} mode="date" initialDate={value} onClose={() => setOpen(false)} onSaved={onSaved} />}
    </>
  );
}

/** Pencil that opens the quick note editor; place it beside a note heading. */
export function QuickEditNoteButton({
  kind,
  id,
  note,
  className,
  onSaved,
}: {
  onSaved?: () => void;
  kind: QuickEditDocumentKind;
  id: string;
  note: string | null | undefined;
  className?: string;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PencilButton label={t("documentQuickEdit.editNote")} onClick={() => setOpen(true)} className={className} />
      {open && <QuickEditDialog kind={kind} id={id} mode="note" initialNote={note} onClose={() => setOpen(false)} onSaved={onSaved} />}
    </>
  );
}

/** Note card: heading with an edit pencil and the note text (or an empty hint). */
export function QuickEditNoteCard({
  kind,
  id,
  note,
  title,
  editable = true,
  className,
  emptyText,
  onSaved,
}: {
  onSaved?: () => void;
  kind: QuickEditDocumentKind;
  id: string;
  note: string | null | undefined;
  title: ReactNode;
  editable?: boolean;
  className?: string;
  emptyText?: string;
}) {
  const t = useTranslations();
  return (
    <div className={cn("rounded-lg border border-border px-4 py-3 text-sm", className)}>
      <div className="mb-1 flex min-h-7 items-center justify-between gap-2">
        <div className="font-semibold text-slate-700 dark:text-slate-200">{title}</div>
        {editable && <QuickEditNoteButton kind={kind} id={id} note={note} className="-mr-2" onSaved={onSaved} />}
      </div>
      <div className={note ? "whitespace-pre-wrap break-words text-slate-700 dark:text-slate-200" : "text-slate-400"}>
        {note || emptyText || t("documentQuickEdit.noNote")}
      </div>
    </div>
  );
}
