"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Loader2, Printer } from "lucide-react";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { setPdfPrintHandler } from "@/lib/print/print-window";

type Job = { target: Window; file: File | null; failed: boolean };

/**
 * Printing in the web app opened from the iPhone Home Screen, where iOS blocks
 * window.print() (see lib/print/print-window.ts): prepares a PDF of the
 * document and hands it to the share sheet, which prints it. iOS opens that
 * only right after a tap, so the sheet has a button for when the PDF took
 * longer or the print page opened by itself.
 */
export function PrintShareSheet() {
  const [job, setJob] = useState<Job | null>(null);

  const finish = useCallback((target: Window) => {
    setJob((current) => (current?.target === target ? null : current));
    target.dispatchEvent(new Event("afterprint"));
  }, []);

  const share = useCallback(async (target: Window, file: File) => {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      // Closing the share sheet ends printing, like closing a print dialog.
      if (!(error instanceof DOMException && error.name === "AbortError")) return;
    }
    finish(target);
  }, [finish]);

  useEffect(() => {
    setPdfPrintHandler((target) => {
      const update = (next: Partial<Job>) => setJob((current) => (current?.target === target ? { ...current, ...next } : current));
      // The caller restores the title on "afterprint"; read it now.
      const name = target.document.title;
      setJob({ target, file: null, failed: false });
      void import("@/lib/print/print-pdf")
        .then(({ createPrintPdf }) => createPrintPdf(target.document, name))
        .then((file) => {
          update({ file });
          if (navigator.userActivation?.isActive) void share(target, file);
        })
        .catch((error) => {
          console.error("Could not prepare the PDF to print", error);
          update({ failed: true });
        });
    });
    return () => setPdfPrintHandler(null);
  }, [share]);

  if (!job) return null;
  const { target, file } = job;
  return (
    <PrintShareDialog
      ready={file !== null}
      failed={job.failed}
      onShare={() => { if (file) void share(target, file); }}
      onClose={() => finish(target)}
    />
  );
}

function PrintShareDialog({ ready, failed, onShare, onClose }: { ready: boolean; failed: boolean; onShare: () => void; onClose: () => void }) {
  const t = useTranslations();
  const surfaceRef = useRef<HTMLDivElement>(null);
  useModalLayer({ onEscape: onClose, elementRef: surfaceRef });

  return createPortal(
    <div className="ios-fade-in fixed inset-0 z-[200] flex items-end bg-black/35 print:hidden">
      <div
        ref={surfaceRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-share-title"
        className="ios-sheet-in mx-auto w-full max-w-xl rounded-t-[26px] bg-canvas px-ios-inset pb-[max(22px,env(safe-area-inset-bottom))] pt-2"
      >
        <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-ios-label-tertiary/70" aria-hidden="true" />
        <h2 id="print-share-title" className="text-[22px] font-bold leading-7 text-ios-label">{t("print.printBtn")}</h2>
        <p className="mt-1.5 text-[15px] leading-5 text-ios-label-secondary" aria-live="polite">
          {failed ? t("print.pdfFailed") : ready ? t("print.pdfReady") : t("print.pdfPreparing")}
        </p>
        <div className="mt-5 space-y-2">
          {!failed && (
            <button
              type="button"
              onClick={onShare}
              disabled={!ready}
              className="flex h-ios-control w-full items-center justify-center gap-2 rounded-[14px] bg-ios-accent text-[17px] font-semibold text-white disabled:opacity-50"
            >
              {ready ? <Printer className="size-5" aria-hidden="true" /> : <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
              {t("print.pdfOpen")}
            </button>
          )}
          <button type="button" onClick={onClose} className="h-ios-control w-full rounded-[14px] text-[17px] text-ios-accent">
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
