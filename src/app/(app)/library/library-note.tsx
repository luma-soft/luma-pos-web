"use client";

import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { MEDIA_LIBRARY_NOTE_MAX_LENGTH } from "./library-utils";

/** A file's note, edited in place. Read-only without `onSave`. */
export function LibraryNote({ note, onSave, onDirtyChange }: {
  note: string | null;
  onSave?: (note: string) => Promise<void>;
  /** Reports unsaved text so the surrounding dialog is not dismissed by accident. */
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const t = useTranslations("mediaLibrary");
  const common = useTranslations("common");
  const labelId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const saved = note?.trim() ?? "";
  const dirty = draft !== null && draft.trim() !== saved;

  useEffect(() => {
    if (!dirty) return;
    onDirtyChange?.(true);
    return () => onDirtyChange?.(false);
  }, [dirty, onDirtyChange]);

  if (!saved && !onSave) return null;

  function stopEditing() {
    setDraft(null);
    setFailed(false);
  }

  async function save() {
    if (!onSave || draft === null || saving) return;
    if (!dirty) return stopEditing();
    setSaving(true);
    setFailed(false);
    try {
      await onSave(draft.trim());
      stopEditing();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h3 id={labelId} className="text-xs font-semibold text-slate-500">{t("note")}</h3>
        {onSave && saved && draft === null && (
          <button
            type="button"
            onClick={() => setDraft(saved)}
            aria-label={t("editNote")}
            className="-my-3 -mr-2 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-primary-700 focus-visible:outline-2 focus-visible:outline-primary-600 dark:text-primary-300"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            {common("edit")}
          </button>
        )}
      </div>
      {draft !== null ? (
        <div className="mt-1.5 space-y-2">
          <Textarea
            autoFocus
            aria-labelledby={labelId}
            rows={5}
            maxLength={MEDIA_LIBRARY_NOTE_MAX_LENGTH}
            value={draft}
            disabled={saving}
            placeholder={t("notePlaceholder")}
            onFocus={(event) => event.target.setSelectionRange(event.target.value.length, event.target.value.length)}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
              // Escape leaves the editor, not the file preview around it.
              event.preventDefault();
              stopEditing();
            }}
          />
          <p className="text-right text-[11px] tabular-nums text-slate-500">
            {draft.length}/{MEDIA_LIBRARY_NOTE_MAX_LENGTH}
          </p>
          {failed && <p role="alert" className="text-xs text-er">{t("errors.note")}</p>}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="flex-1" disabled={saving} onClick={stopEditing}>
              {common("cancel")}
            </Button>
            <Button size="sm" className="flex-1" loading={saving} disabled={!dirty} onClick={() => void save()}>
              {common("save")}
            </Button>
          </div>
        </div>
      ) : saved ? (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6">{saved}</p>
      ) : (
        <button
          type="button"
          onClick={() => setDraft("")}
          className="mt-1.5 flex min-h-11 w-full items-center gap-2 rounded-lg border border-dashed border-border px-3 text-sm font-medium text-slate-500 transition hover:border-primary-300 hover:text-primary-700 focus-visible:outline-2 focus-visible:outline-primary-600 dark:hover:text-primary-300"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("addNote")}
        </button>
      )}
    </div>
  );
}
