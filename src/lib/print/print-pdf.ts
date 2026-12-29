import { buildImagePdf, type PdfImagePage } from "./pdf-file";
import { paginate } from "./paginate";

/**
 * Turns the document a page would print into a PDF, in the browser.
 *
 * iOS blocks window.print() in a web app opened from the Home Screen, while
 * the share sheet prints PDF files. The printed part of the page is laid out
 * again in a hidden frame with the print styles switched on, drawn page by
 * page, and saved as pictures.
 */

const PX_PER_MM = 96 / 25.4;
/** ~250 dpi: sharp on paper, and an A4 page stays under iOS canvas limits. */
const RESOLUTION = 2.6;
const MAX_CANVAS_SIDE = 16_000;
const MAX_CANVAS_AREA = 16_000_000;
/** Blank space drawn under the document to check that nothing was left out. */
const TAIL = 600;

/** What gets printed, in order of preference; matches the print rules in globals.css. */
const PRINT_ROOTS = [
  ["pos-printing", ".pos-print-root"],
  ["electrical-labels-printing", ".electrical-labels-print-root"],
  ["hikvision-quote-printing", ".hikvision-quote-print-root"],
  [null, ".label-print-root"],
  [null, ".print-document-root"],
] as const;

interface Paper {
  width: number;
  /** null: a receipt roll, one page as long as its content. */
  height: number | null;
  margin: number;
}

function findPrintRoot(doc: Document) {
  for (const [bodyClass, selector] of PRINT_ROOTS) {
    if (bodyClass && !doc.body.classList.contains(bodyClass)) continue;
    const element = doc.querySelector<HTMLElement>(selector);
    if (element) return { element, bodyClass, selector };
  }
  throw new Error("PRINT_ROOT_NOT_FOUND");
}

/** Paper size and margins, as set by the @page rules of each kind of document. */
function paperFor(root: HTMLElement, selector: string): Paper {
  if (root.querySelector(".print-document--a4")) return { width: 210, height: 297, margin: 12 };
  if (root.querySelector(".print-document--a5")) return { width: 148, height: 210, margin: 10 };
  if (root.querySelector(".print-document")) return { width: 80, height: null, margin: 0 };
  if (selector === ".label-print-root") return { width: 210, height: 297, margin: 6 };
  if (selector === ".electrical-labels-print-root" || selector === ".hikvision-quote-print-root") return { width: 210, height: 297, margin: 0 };
  const landscape = Array.from(root.ownerDocument.querySelectorAll("style"), (style) => style.textContent ?? "").some((css) => /@page\s*{[^}]*landscape/.test(css));
  return landscape ? { width: 297, height: 210, margin: 10 } : { width: 210, height: 297, margin: 10 };
}

/** Every stylesheet of the page, with its print rules made unconditional. */
function printStyles(doc: Document): string {
  const css: string[] = [];
  for (const sheet of Array.from(doc.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) css.push(rule.cssText);
    } catch {
      // A stylesheet from another site cannot be read.
    }
  }
  return css.join("\n").replace(/@media\s+print\b/g, "@media all");
}

function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** A picture drawn from SVG may not load files, so images travel inside it. */
async function inlineImages(source: HTMLElement, clone: HTMLElement) {
  const originals = Array.from(source.querySelectorAll("img"));
  await Promise.all(Array.from(clone.querySelectorAll("img"), async (image, index) => {
    const url = originals[index]?.currentSrc || originals[index]?.src;
    image.removeAttribute("srcset");
    image.removeAttribute("loading");
    if (!url) return;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      image.src = await blobDataUrl(await response.blob());
      await image.decode();
    } catch {
      // Keep the space it takes, without a broken-image mark.
      image.style.visibility = "hidden";
      image.removeAttribute("src");
    }
  }));
}

/**
 * A collapsed 1px table border takes 0.66px on the phone's 3x screen but a
 * whole pixel in the drawn picture, so each row would sit a little lower there
 * than where it was measured. Fixed whole-pixel rows are equal in both.
 */
function fixRowHeights(body: HTMLElement) {
  const rows = Array.from(body.querySelectorAll("tr"), (row) => [row, row.getBoundingClientRect().height] as const);
  for (const [row, height] of rows) if (height > 0) row.style.height = `${Math.ceil(height + 0.5)}px`;
}

function breakPoints(body: HTMLElement) {
  const forcedBreaks: number[] = [];
  const keepTogether: { top: number; bottom: number }[] = [];
  const view = body.ownerDocument.defaultView!;
  for (const element of Array.from(body.querySelectorAll<HTMLElement>("*"))) {
    const style = view.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    if (rect.height === 0) continue;
    if (style.breakBefore === "page") forcedBreaks.push(rect.top);
    if (style.breakAfter === "page") forcedBreaks.push(rect.bottom);
    if (style.breakInside === "avoid" || element.tagName === "TR") keepTogether.push({ top: rect.top, bottom: rect.bottom });
  }
  return { forcedBreaks, keepTogether };
}

/**
 * True when the document was drawn taller than it was measured. Printing then
 * would silently drop its last lines, such as the total.
 */
function hasContentBelow(picture: HTMLImageElement, width: number, height: number): boolean {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = TAIL;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("PRINT_CANVAS_FAILED");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, TAIL);
  context.drawImage(picture, 0, -height, width, height + TAIL);
  // Leave out the first pixels: a bottom border may be rounded onto them.
  const { data } = context.getImageData(0, 2, width, TAIL - 2);
  canvas.width = canvas.height = 0;
  return data.some((value, index) => index % 4 !== 3 && value < 200);
}

async function canvasJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
  if (!blob) throw new Error("PRINT_CANVAS_FAILED");
  return new Uint8Array(await blob.arrayBuffer());
}

export async function createPrintPdf(doc: Document, name: string): Promise<File> {
  const { element, bodyClass, selector } = findPrintRoot(doc);
  const paper = paperFor(element, selector);
  const paperWidth = paper.width - paper.margin * 2;
  let width = Math.round(paperWidth * PX_PER_MM);

  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:10px;border:0;visibility:hidden`;
  document.body.appendChild(frame);
  try {
    const page = frame.contentDocument!;
    // Without a doctype the frame lays tables out in quirks mode, so rows would
    // be measured at another height than they are drawn at.
    page.open();
    page.write("<!doctype html><html><head></head><body></body></html>");
    page.close();
    const theme = doc.documentElement.dataset.theme ?? "";
    page.documentElement.lang = doc.documentElement.lang;
    // Paper is always the light theme.
    page.documentElement.dataset.theme = theme;
    page.documentElement.dataset.mode = "light";
    const styles = page.createElement("style");
    styles.textContent = printStyles(doc);
    page.head.appendChild(styles);
    if (bodyClass) page.body.className = bodyClass;
    page.body.style.cssText = `margin:0;width:${width}px;background:#fff`;

    const clone = page.importNode(element, true);
    await inlineImages(element, clone);
    page.body.appendChild(clone);
    // A table wider than the paper: lay it out wider and print it smaller, as
    // browsers do, instead of cutting off its last column.
    const contentWidth = Math.ceil(Math.max(...Array.from(page.body.querySelectorAll("*"), (part) => part.getBoundingClientRect().right)));
    if (contentWidth > width + 1) {
      width = contentWidth;
      frame.style.width = page.body.style.width = `${width}px`;
    }
    const pxPerMm = width / paperWidth;
    fixRowHeights(page.body);

    const height = Math.ceil(clone.getBoundingClientRect().bottom);
    const pageHeight = paper.height === null ? height : (paper.height - paper.margin * 2) * pxPerMm;
    const slices = paginate(height, pageHeight, paper.height === null ? {} : breakPoints(page.body));

    // Safari only lets a canvas be read back when the SVG is a data: URL.
    const html = new XMLSerializer().serializeToString(page.documentElement);
    const picture = new Image();
    picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" data-theme="${theme}" data-mode="light" width="${width}" height="${height + TAIL}"><foreignObject width="${width}" height="${height + TAIL}">${html}</foreignObject></svg>`,
    )}`;
    await picture.decode();
    // Safari can report the SVG ready before the images inside it are.
    if (clone.querySelector("img")) await new Promise((resolve) => setTimeout(resolve, 200));

    if (hasContentBelow(picture, width, height)) throw new Error("PRINT_HEIGHT_MISMATCH");

    const pages: PdfImagePage[] = [];
    for (const slice of slices) {
      // A row's bottom border belongs to the next row: keep it on this page too.
      const sliceHeight = Math.max(1, Math.min(slice.bottom + 1, height) - slice.top);
      const scale = Math.min(RESOLUTION, MAX_CANVAS_SIDE / sliceHeight, Math.sqrt(MAX_CANVAS_AREA / (width * sliceHeight)));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(sliceHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("PRINT_CANVAS_FAILED");
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(picture, 0, -slice.top * scale, width * scale, (height + TAIL) * scale);
      pages.push({
        jpeg: await canvasJpeg(canvas),
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
        pageWidth: paper.width,
        pageHeight: paper.height ?? sliceHeight / pxPerMm,
        left: paper.margin,
        top: paper.margin,
        width: paperWidth,
        height: sliceHeight / pxPerMm,
      });
      // iOS frees canvas memory late unless it is given back.
      canvas.width = canvas.height = 0;
    }
    return new File([buildImagePdf(pages)], `${name || "phieu"}.pdf`, { type: "application/pdf" });
  } finally {
    frame.remove();
  }
}
