"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Loader2, Printer, Share } from "lucide-react";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { setPdfSheet, type PdfJob } from "@/lib/print/print-window";

type OpenJob = { job: PdfJob; file: File | null; failed: boolean };

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Prepares a PDF of a document and hands it to the system share sheet: to send
 * it to a customer, and to print in the web app opened from the iPhone Home
 * Screen, where iOS blocks window.print() (see lib/print/print-window.ts).
 * Browsers open the share sheet only right after a tap, so this has a button
 * for when the PDF took longer or the print page opened by itself. Browsers
 * that cannot share files download the PDF.
 */
export function PrintShareSheet() {
  const [current, setCurrent] = useState<OpenJob | null>(null);

  const finish = useCallback((job: PdfJob) => {
    setCurrent((open) => (open?.job === job ? null : open));
    job.onClose?.();
  }, []);

  const share = useCallback(async (job: PdfJob, file: File) => {
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else download(file);
    } catch (error) {
      // Closing the share sheet ends the job, like closing a print dialog.
      if (!(error instanceof DOMException && error.name === "AbortError")) return;
    }
    finish(job);
  }, [finish]);

  useEffect(() => {
    setPdfSheet((job) => {
      // False once the sheet was closed: do not open the share sheet then.
      let open = true;
      const tracked: PdfJob = { ...job, onClose: () => { open = false; job.onClose?.(); } };
      const update = (next: Partial<OpenJob>) => setCurrent((now) => (now?.job === tracked ? { ...now, ...next } : now));
      setCurrent({ job: tracked, file: null, failed: false });
      void tracked.create()
        .then((file) => {
          update({ file });
          if (open && navigator.userActivation?.isActive) void share(tracked, file);
        })
        .catch((error) => {
          console.error("Could not prepare the PDF", error);
          update({ failed: true });
        });
    });
    return () => setPdfSheet(null);
  }, [share]);

  if (!current) return null;
  const { job, file, failed } = current;
  return (
    <PrintShareDialog
      purpose={job.purpose}
      ready={file !== null}
      failed={failed}
      onShare={() => { if (file) void share(job, file); }}
      onClose={() => finish(job)}
    />
  );
}

function PrintShareDialog({ purpose, ready, failed, onShare, onClose }: { purpose: PdfJob["purpose"]; ready: boolean; failed: boolean; onShare: () => void; onClose: () => void }) {
  const t = useTranslations();
  const surfaceRef = useRef<HTMLDivElement>(null);
  useModalLayer({ onEscape: onClose, elementRef: surfaceRef });
  const text = {
    print: { title: t("print.printBtn"), preparing: t("print.pdfPreparing"), ready: t("print.pdfReady"), failed: t("print.pdfFailed"), action: t("print.pdfOpen") },
    share: { title: t("print.shareBtn"), preparing: t("print.pdfPreparing"), ready: t("print.pdfShareReady"), failed: t("print.pdfFailed"), action: t("print.pdfSend") },
    file: { title: t("print.fileTitle"), preparing: t("print.filePreparing"), ready: t("print.fileReady"), failed: t("print.fileFailed"), action: t("print.fileOpen") },
  }[purpose];
  const Icon = purpose === "print" ? Printer : Share;

  return createPortal(
    <div className="ios-fade-in fixed inset-0 z-[200] flex items-end bg-black/35 print:hidden lg:items-center">
      <div
        ref={surfaceRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="print-share-title"
        className="ios-sheet-in mx-auto w-full max-w-xl rounded-t-[26px] bg-canvas px-ios-inset pb-[max(22px,env(safe-area-inset-bottom))] pt-2 lg:max-w-md lg:rounded-b-[26px] lg:pt-5"
      >
        <div className="mx-auto mb-3 h-[5px] w-9 rounded-full bg-ios-label-tertiary/70 lg:hidden" aria-hidden="true" />
        <h2 id="print-share-title" className="text-[22px] font-bold leading-7 text-ios-label">{text.title}</h2>
        <p className="mt-1.5 text-[15px] leading-5 text-ios-label-secondary" aria-live="polite">
          {failed ? text.failed : ready ? text.ready : text.preparing}
        </p>
        <div className="mt-5 space-y-2">
          {!failed && (
            <button
              type="button"
              onClick={onShare}
              disabled={!ready}
              className="flex h-ios-control w-full items-center justify-center gap-2 rounded-[14px] bg-ios-accent text-[17px] font-semibold text-white disabled:opacity-50"
            >
              {ready ? <Icon className="size-5" aria-hidden="true" /> : <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
              {text.action}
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
