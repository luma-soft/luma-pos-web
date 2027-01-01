import { isInstalledApp } from "@/lib/installed-app";

export interface PdfJob {
  /** "file": any file to save or send, not a PDF of a document. */
  purpose: "print" | "share" | "file";
  create: () => Promise<File>;
  onClose?: () => void;
}

let openPdfSheet: ((job: PdfJob) => void) | null = null;

/** Set by PrintShareSheet, which is mounted once in the root layout. */
export function setPdfSheet(open: ((job: PdfJob) => void) | null) {
  openPdfSheet = open;
}

/**
 * True in a web app opened from the iPhone/iPad Home Screen. iOS ignores
 * window.print() there: no dialog, and no beforeprint/afterprint events.
 */
export function printsThroughPdf(): boolean {
  return isInstalledApp()
    && typeof navigator.canShare === "function";
}

/**
 * Use instead of window.print(). Where iOS blocks printing it opens the share
 * sheet with a PDF of the same document. "afterprint" fires on `target` when
 * that is closed too, so callers clean up in one way.
 */
export function printWindow(target: Window = window) {
  if (!openPdfSheet || !printsThroughPdf()) {
    target.print();
    return;
  }
  // The caller restores the title on "afterprint"; read it now.
  const name = target.document.title;
  openPdfSheet({
    purpose: "print",
    create: async () => (await import("./print-pdf")).createPrintPdf(target.document, name),
    onClose: () => { target.dispatchEvent(new Event("afterprint")); },
  });
}

/**
 * Sends the document of a print page as a PDF. The page itself needs a login,
 * so its link is of no use to a customer.
 */
export function sharePrintPage(href: string, name: string) {
  openPdfSheet?.({
    purpose: "share",
    create: async () => (await import("./share-pdf")).createPrintPagePdf(href, name),
  });
}

/** Prepares a file and opens the share sheet for it; false where files cannot be shared. */
export function openFileSheet(create: () => Promise<File>): boolean {
  if (!openPdfSheet || typeof navigator.canShare !== "function") return false;
  openPdfSheet({ purpose: "file", create });
  return true;
}
