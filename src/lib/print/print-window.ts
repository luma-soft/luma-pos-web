type PdfPrintHandler = (target: Window) => void;

let pdfPrintHandler: PdfPrintHandler | null = null;

/** Set by PrintShareSheet, which is mounted once in the root layout. */
export function setPdfPrintHandler(handler: PdfPrintHandler | null) {
  pdfPrintHandler = handler;
}

/**
 * True in a web app opened from the iPhone/iPad Home Screen. iOS ignores
 * window.print() there: no dialog, and no beforeprint/afterprint events.
 */
export function printsThroughPdf(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true
    && typeof navigator.canShare === "function";
}

/**
 * Use instead of window.print(). Where iOS blocks printing it opens the share
 * sheet with a PDF of the same document. "afterprint" fires on `target` when
 * that is closed too, so callers clean up in one way.
 */
export function printWindow(target: Window = window) {
  if (pdfPrintHandler && printsThroughPdf()) pdfPrintHandler(target);
  else target.print();
}
