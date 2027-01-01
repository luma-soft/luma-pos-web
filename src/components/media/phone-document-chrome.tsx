"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ArrowDownToLine, Info, Trash2, X } from "lucide-react";
import { useKeyboardFrame } from "@/components/use-keyboard-inset";
import { cn } from "@/lib/utils";

/** Top bar of the phone document reader, like the iOS one: close, title, info and download. */
export function PhoneDocumentHeader({ title, subtitle, downloadHref, onClose, onInfo, onDelete }: {
  title: string;
  subtitle: string;
  downloadHref: string;
  onClose: () => void;
  onInfo: () => void;
  /** Left out when the file cannot be deleted from here. */
  onDelete?: () => void;
}) {
  const t = useTranslations("mediaLibrary");
  const common = useTranslations("common");
  const circle = "grid size-[42px] shrink-0 place-items-center rounded-full border border-black/[0.06] bg-surface shadow-[0_2px_10px_rgb(0_0_0/0.08)] outline-none focus-visible:ring-2 focus-visible:ring-ios-accent dark:border-white/10";
  return (
    <div className="flex shrink-0 items-center gap-2 bg-canvas px-ios-inset pb-2.5 pt-[calc(env(safe-area-inset-top)+0.5rem)] lg:hidden">
      <button type="button" onClick={onClose} aria-label={common("close")} data-button-radius="pill" className={cn(circle, "text-ios-label")}>
        <X className="size-[18px]" strokeWidth={2.6} aria-hidden="true" />
      </button>
      <div className="min-w-0 flex-1 px-1">
        <p className="truncate text-[15px] font-semibold">{title}</p>
        <p className="truncate text-[12px] text-ios-label-secondary">{subtitle}</p>
      </div>
      {onDelete && (
        <button type="button" onClick={onDelete} aria-label={common("delete")} data-button-radius="pill" className={cn(circle, "text-ios-red")}>
          <Trash2 className="size-[18px]" strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}
      <button type="button" onClick={onInfo} aria-label={t("info")} data-button-radius="pill" className={cn(circle, "text-ios-accent")}>
        <Info className="size-5" strokeWidth={2.2} aria-hidden="true" />
      </button>
      <a
        href={downloadHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t("download")}
        data-button-radius="pill"
        className={cn(circle, "text-ios-accent")}
      >
        <ArrowDownToLine className="size-5" strokeWidth={2.4} aria-hidden="true" />
      </a>
    </div>
  );
}

/** Bottom sheet with the file details, shown over a phone viewer. */
export function PhoneFileInfoSheet({ keepOpen = false, onClose, children }: {
  /** Unsaved text inside: a tap outside does not close the sheet. */
  keepOpen?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const t = useTranslations("mediaLibrary");
  const common = useTranslations("common");
  const keyboard = useKeyboardFrame();
  return (
    <div
      data-keyboard-aware=""
      className="fixed inset-0 z-10 flex items-end bg-black/40 lg:hidden"
      style={keyboard.inset ? { paddingBottom: keyboard.inset } : undefined}
      onClick={() => { if (!keepOpen) onClose(); }}
    >
      <div
        role="dialog"
        aria-label={t("info")}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-[80dvh] w-full flex-col rounded-t-[22px] bg-canvas text-foreground"
        style={keyboard.inset ? { maxHeight: keyboard.visibleHeight - 16 } : undefined}
      >
        <div className="flex items-center gap-3 px-ios-inset pb-1 pt-3">
          <h2 className="min-w-0 flex-1 truncate text-[17px] font-semibold">{t("info")}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={common("close")}
            data-button-radius="pill"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-black/[0.06] text-ios-label-secondary dark:bg-white/10"
          >
            <X className="size-4" strokeWidth={2.6} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
          {children}
        </div>
      </div>
    </div>
  );
}
