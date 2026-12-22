export const PDF_MIN_ZOOM = 0.5;
export const PDF_MAX_ZOOM = 5;
/** iOS Safari refuses canvases above 16.7 million pixels; stay well below it. */
export const PDF_MAX_CANVAS_PIXELS = 12_000_000;

export type PdfPageSize = { width: number; height: number };

export function isPdfFile(file: { mimeType: string; fileName: string }) {
  const mimeType = file.mimeType.split(";")[0].trim().toLowerCase();
  if (mimeType === "application/pdf") return true;
  // Old uploads can carry a generic type; the extension then decides.
  return ["", "application/octet-stream"].includes(mimeType) && /\.pdf$/i.test(file.fileName.trim());
}

/**
 * Addresses the PDF reader can fetch from this page, best first. The store
 * Mac's signed links carry the public address, but their token works on any
 * address of the server, so they become same-origin; other storage goes
 * through `relayUrl`, the API address that sends the file itself.
 */
export function pdfSourceUrls(signedUrl: string | null | undefined, relayUrl: string) {
  const signed = signedUrl && URL.canParse(signedUrl) ? new URL(signedUrl) : null;
  return signed?.pathname === "/api/media/local/download"
    ? [`${signed.pathname}${signed.search}`, relayUrl]
    : [relayUrl];
}

export function clampPdfZoom(zoom: number) {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(PDF_MAX_ZOOM, Math.max(PDF_MIN_ZOOM, zoom));
}

/** Next zoom step of the +/- buttons, on a fixed ladder so 100% is always reachable. */
export function steppedPdfZoom(zoom: number, direction: 1 | -1) {
  const steps = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5];
  const next = direction === 1
    ? steps.find((step) => step > zoom + 0.01)
    : steps.findLast((step) => step < zoom - 0.01);
  return next ?? clampPdfZoom(zoom);
}

/** Device pixels per CSS pixel for one page canvas, capped by the canvas limit. */
export function pdfCanvasScale(width: number, height: number, devicePixelRatio: number) {
  const area = width * height;
  if (!(area > 0)) return 1;
  return Math.min(Math.max(1, devicePixelRatio || 1), Math.sqrt(PDF_MAX_CANVAS_PIXELS / area));
}

/** Percentage loaded, or null while the total size is unknown. */
export function pdfLoadPercent(loaded: number, total: number) {
  if (!(total > 0) || !(loaded >= 0)) return null;
  return Math.min(100, Math.round((loaded / total) * 100));
}
