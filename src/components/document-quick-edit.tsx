"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Pencil, X } from "lucide-react";
import { settleAction } from "@/lib/settle-action";
import { updateDocumentQuickInfo, type QuickEditDocumentInput, type QuickEditDocumentKind } from "@/lib/actions/document-quick-edit";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { toLocalDateTimeValue } from "@/components/document-time-field";
import { Button } from "@/components/ui/button";
import { modalActionSizeClassName } from "@/components/ui/button-variants";
import { DateInput } from "@/components/ui/date-input";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { cn, formatDate } from "@/lib/utils";

const iconButtonClassName = "h-11 w-11 shrink-0 transition-colors lg:h-7 lg:w-7";

/** Saves a quick edit, shows backend errors, then refreshes server data. */
function useQuickEditSave(onSaved?: () => void) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [busy, setBusy] = useState(false);
  async function save(input: QuickEditDocumentInput) {
    if (busy) return false;
    setBusy(true);
    const result = await settleAction(updateDocumentQuickInfo(input));
    setBusy(false);
    if (!result.ok) {
      await dialog.alert({ description: t(result.error as never), variant: "destructive" });
      return false;
    }
    onSaved?.();
    router.refresh();
    return true;
  }
  return { busy, save };
}

function QuickEditNoteDialog({
  kind,
  id,
  initialNote,
  onClose,
  onSaved,
}: {
  kind: QuickEditDocumentKind;
  id: string;
  initialNote?: string | null;
  onClose: () => void;
  /** Called after a save; lets client-fetched views reload their own data. */
  onSaved?: () => void;
}) {
  const t = useTranslations();
  const ref = useRef<HTMLDivElement>(null);
  const { busy, save } = useQuickEditSave(onSaved);
  const [noteValue, setNoteValue] = useState(initialNote ?? "");
  const close = () => { if (!busy) onClose(); };
  useModalLayer({ open: true, onEscape: close, elementRef: ref });

  async function submit() {
    if (await save({ kind, id, note: noteValue })) onClose();
  }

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
          <h2 id="document-quick-edit-title" className="font-semibold text-slate-900 dark:text-slate-100">{t("documentQuickEdit.noteTitle")}</h2>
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
        <form className="space-y-2 p-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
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
        </form>
        <div className="flex justify-end gap-2 border-t border-border-soft px-4 py-3">
          <Button type="button" variant="outline" size="sm" className={modalActionSizeClassName} onClick={close} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button type="button" size="sm" className={modalActionSizeClassName} onClick={() => void submit()} disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("common.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Pencil that opens the Luma calendar right away; "Áp dụng" saves the new
 * document time. Future days are disabled.
 */
export function QuickEditDateButton({
  kind,
  id,
  value,
  className,
  onSaved,
}: {
  kind: QuickEditDocumentKind;
  id: string;
  value: Date | string;
  className?: string;
  onSaved?: () => void;
}) {
  const t = useTranslations();
  const { busy, save } = useQuickEditSave(onSaved);
  const current = toLocalDateTimeValue(new Date(value));
  if (busy) {
    return (
      <span className={cn("inline-grid place-items-center text-slate-400", iconButtonClassName, className)} role="status" aria-label={t("common.save")}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      </span>
    );
  }
  return (
    <DateInput
      type="datetime-local"
      triggerOnly
      required
      value={current}
      max={toLocalDateTimeValue(new Date())}
      triggerLabel={t("documentQuickEdit.editDate")}
      triggerIcon={<Pencil className="h-3.5 w-3.5" />}
      triggerClassName={cn(iconButtonClassName, className)}
      onChange={(event) => {
        const next = event.target.value;
        if (next && next !== current) void save({ kind, id, documentTime: new Date(next).toISOString() });
      }}
    />
  );
}

/** Document date with an inline pencil that opens the calendar. */
export function QuickEditDate({
  kind,
  id,
  value,
  editable = true,
  className,
  onSaved,
}: {
  kind: QuickEditDocumentKind;
  id: string;
  value: Date | string;
  editable?: boolean;
  className?: string;
  onSaved?: () => void;
}) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)}>
      <span>{formatDate(value)}</span>
      {editable && <QuickEditDateButton kind={kind} id={id} value={value} onSaved={onSaved} />}
    </span>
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
  kind: QuickEditDocumentKind;
  id: string;
  note: string | null | undefined;
  className?: string;
  onSaved?: () => void;
}) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const label = t("documentQuickEdit.editNote");
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        title={label}
        className={cn(
          "inline-grid place-items-center rounded-md text-slate-400 hover:bg-surface-2 hover:text-primary-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
          iconButtonClassName,
          className,
        )}
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
      {open && <QuickEditNoteDialog kind={kind} id={id} initialNote={note} onClose={() => setOpen(false)} onSaved={onSaved} />}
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
  kind: QuickEditDocumentKind;
  id: string;
  note: string | null | undefined;
  title: ReactNode;
  editable?: boolean;
  className?: string;
  emptyText?: string;
  onSaved?: () => void;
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
