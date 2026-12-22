import { expect, test } from "bun:test";

import { outdatedPdfjsAssets } from "../../../scripts/sync-pdfjs-assets.mjs";
import {
  PDF_MAX_CANVAS_PIXELS,
  clampPdfZoom,
  isPdfFile,
  pdfCanvasScale,
  pdfLoadPercent,
  pdfSourceUrls,
  steppedPdfZoom,
} from "./pdf-viewer-utils";

test("PDF files are recognised by type, or by extension when the type is generic", () => {
  expect(isPdfFile({ mimeType: "application/pdf", fileName: "bao-gia" })).toBe(true);
  expect(isPdfFile({ mimeType: "Application/PDF; charset=binary", fileName: "a" })).toBe(true);
  expect(isPdfFile({ mimeType: "application/octet-stream", fileName: "BAO GIA.PDF" })).toBe(true);
  expect(isPdfFile({ mimeType: "image/png", fileName: "scan.pdf" })).toBe(false);
  expect(isPdfFile({ mimeType: "application/msword", fileName: "a.doc" })).toBe(false);
});

test("zoom steps stay in range and pass through 100%", () => {
  expect(steppedPdfZoom(0.9, 1)).toBe(1);
  expect(steppedPdfZoom(1.1, -1)).toBe(1);
  expect(steppedPdfZoom(5, 1)).toBe(5);
  expect(steppedPdfZoom(0.5, -1)).toBe(0.5);
  expect(clampPdfZoom(99)).toBe(5);
  expect(clampPdfZoom(Number.NaN)).toBe(1);
});

test("page canvases never exceed the browser canvas limit", () => {
  expect(pdfCanvasScale(400, 566, 3)).toBe(3);
  const scale = pdfCanvasScale(2000, 2828, 3);
  expect(2000 * scale * 2828 * scale).toBeLessThanOrEqual(PDF_MAX_CANVAS_PIXELS + 1);
  expect(pdfCanvasScale(0, 0, 2)).toBe(1);
});

test("load progress is hidden while the size is unknown", () => {
  expect(pdfLoadPercent(50, 200)).toBe(25);
  expect(pdfLoadPercent(300, 200)).toBe(100);
  expect(pdfLoadPercent(50, 0)).toBeNull();
});

test("public/pdfjs matches the installed pdfjs-dist (run `bun run pdfjs:assets`)", () => {
  expect(outdatedPdfjsAssets()).toEqual([]);
});

test("the reader loads the store's own signed link first and any other storage through the API", () => {
  const relay = "/api/file?content=1";
  expect(pdfSourceUrls("https://pos.example/api/media/local/download?token=a.b", relay))
    .toEqual(["/api/media/local/download?token=a.b", relay]);
  expect(pdfSourceUrls("https://bucket.example/file.pdf?sig=1", relay)).toEqual([relay]);
  expect(pdfSourceUrls(undefined, relay)).toEqual([relay]);
});
