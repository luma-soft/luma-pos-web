import { PDF_CHUNK_BYTES, openPdfSource } from "./pdf-source";

const PDF_AUTO_FETCH_BYTES = 40 * 1024 * 1024;

/** Opens a PDF with pdf.js, loading it piece by piece when the server allows. */
export async function openPdf(urls: readonly string[], { signal, firstPageOnly = false, onProgress, onFailure }: {
  signal: AbortSignal;
  /** Load only what the requested pages need. */
  firstPageOnly?: boolean;
  onProgress?: (loaded: number, total: number) => void;
  /** A later piece of the file could not be loaded. */
  onFailure: () => void;
}) {
  // The legacy build also runs on the older Safari versions still on phones.
  const [pdfjs, source] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    openPdfSource(urls, { signal, onProgress }),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const assets = {
    cMapUrl: "/pdfjs/cmaps/",
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  };
  if (source.kind === "whole") return pdfjs.getDocument({ ...assets, data: source.data });
  const range = new pdfjs.PDFDataRangeTransport(source.length, source.first);
  range.requestDataRange = (begin, end) => {
    source.read(begin, end).then(
      (chunk) => {
        if (!signal.aborted) range.onDataRange(begin, chunk);
      },
      () => {
        if (!signal.aborted) onFailure();
      },
    );
  };
  return pdfjs.getDocument({
    ...assets,
    range,
    rangeChunkSize: PDF_CHUNK_BYTES,
    disableStream: true,
    // Very long files stay out of the phone's memory; pages load when reached.
    disableAutoFetch: firstPageOnly || source.length > PDF_AUTO_FETCH_BYTES,
  });
}

/** Draws page 1 on white as a JPEG `width` pixels wide. */
export async function drawPdfFirstPage(urls: readonly string[], width: number, signal: AbortSignal): Promise<Blob> {
  let fail: (error: Error) => void = () => {};
  const failure = new Promise<never>((_, reject) => {
    fail = reject;
  });
  const task = await openPdf(urls, {
    signal,
    firstPageOnly: true,
    onFailure: () => fail(new Error("PDF_LOAD_FAILED")),
  });
  const canvas = document.createElement("canvas");
  try {
    return await Promise.race([failure, (async () => {
      const page = await (await task.promise).getPage(1);
      const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      await page.render({ canvas, viewport, background: "#fff" }).promise;
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (!blob) throw new Error("PDF_DRAW_FAILED");
      return blob;
    })()]);
  } finally {
    canvas.width = canvas.height = 0;
    void task.destroy();
  }
}
