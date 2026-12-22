"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, Minus, Plus } from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PDF_CHUNK_BYTES, openPdfSource } from "./pdf-source";
import {
  PDF_MAX_ZOOM,
  PDF_MIN_ZOOM,
  clampPdfZoom,
  pdfCanvasScale,
  pdfLoadPercent,
  steppedPdfZoom,
  type PdfPageSize,
} from "./pdf-viewer-utils";

const PAGE_GAP = 12;
const RENDER_DELAY_MS = 120;
const PDF_AUTO_FETCH_BYTES = 40 * 1024 * 1024;

async function openPdf(urls: readonly string[], { signal, onProgress, onFailure }: {
  signal: AbortSignal;
  onProgress: (loaded: number, total: number) => void;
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
    disableAutoFetch: source.length > PDF_AUTO_FETCH_BYTES,
  });
}

type LoadState =
  | { status: "loading"; percent: number | null }
  | { status: "ready"; document: PDFDocumentProxy; firstSize: PdfPageSize }
  | { status: "error"; reason: "load" | "password" };

/** Where a point of the document must stay on screen while the zoom changes. */
type ZoomAnchor = { page: number; x: number; y: number; clientX: number; clientY: number };

/**
 * Continuous PDF reader drawn with pdf.js, so it behaves the same on desktop
 * and phones (iOS Safari shows only the first page of an embedded PDF, Android
 * Chrome none). Zoom: buttons, Ctrl/⌘ + wheel, pinch and double tap.
 */
export function PdfViewer({ urls, title, sizeBytes = 0, className }: {
  /** Equivalent addresses of the file, best first. Read once: remount (`key`) for another file. */
  urls: readonly string[];
  title: string;
  /** Known file size, for the progress shown while the server sends none. */
  sizeBytes?: number;
  className?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  return (
    <PdfReader
      key={attempt}
      urls={urls}
      title={title}
      sizeBytes={sizeBytes}
      className={className}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}

function PdfReader({ urls: currentUrls, title, sizeBytes, className, onRetry }: {
  urls: readonly string[];
  title: string;
  sizeBytes: number;
  className?: string;
  onRetry: () => void;
}) {
  const t = useTranslations("pdfViewer");
  // Signed links change whenever the item is resolved again; keep reading.
  const [urls] = useState(currentUrls);
  const [state, setState] = useState<LoadState>({ status: "loading", percent: null });
  const [viewportWidth, setViewportWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  const anchorRef = useRef<ZoomAnchor | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let task: PDFDocumentLoadingTask | null = null;
    const fail = (reason: "load" | "password") => {
      if (!signal.aborted) setState({ status: "error", reason });
    };
    void (async () => {
      try {
        task = await openPdf(urls, {
          signal,
          onProgress: (loaded, total) => {
            if (!signal.aborted) setState({ status: "loading", percent: pdfLoadPercent(loaded, total || sizeBytes) });
          },
          onFailure: () => fail("load"),
        });
        if (signal.aborted) return void task.destroy();
        const pdf = await task.promise;
        const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 });
        if (!signal.aborted) setState({ status: "ready", document: pdf, firstSize: { width, height } });
      } catch (error) {
        fail(error instanceof Error && error.name === "PasswordException" ? "password" : "load");
      }
    })();
    return () => {
      controller.abort();
      void task?.destroy();
    };
  }, [urls, sizeBytes]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const observer = new ResizeObserver(() => setViewportWidth(scroller.clientWidth));
    observer.observe(scroller);
    return () => observer.disconnect();
  }, []);

  const updateCurrentPage = useCallback(() => {
    const scroller = scrollRef.current;
    const content = contentRef.current;
    if (!scroller || !content) return;
    const box = scroller.getBoundingClientRect();
    const middle = box.top + box.height / 2;
    let page = 1;
    for (const element of content.children) {
      if (element.getBoundingClientRect().top > middle) break;
      page = Number((element as HTMLElement).dataset.page);
    }
    setCurrentPage(page);
  }, []);

  /** Remembers which document point sits under (clientX, clientY). */
  const anchorAt = useCallback((clientX: number, clientY: number): ZoomAnchor | null => {
    const pages = [...(contentRef.current?.children ?? [])] as HTMLElement[];
    const element = pages.find((page) => page.getBoundingClientRect().bottom + PAGE_GAP >= clientY) ?? pages.at(-1);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    return {
      page: Number(element.dataset.page),
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
      clientX,
      clientY,
    };
  }, []);

  const zoomTo = useCallback((next: number, anchor?: ZoomAnchor | null) => {
    const value = clampPdfZoom(next);
    if (value === zoomRef.current) return;
    if (anchor === undefined) {
      const box = scrollRef.current?.getBoundingClientRect();
      anchor = box ? anchorAt(box.left + box.width / 2, box.top + box.height / 2) : null;
    }
    anchorRef.current = anchor;
    zoomRef.current = value;
    setZoom(value);
  }, [anchorAt]);

  // Keep the anchored point in place once the pages have their new size.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const scroller = scrollRef.current;
    anchorRef.current = null;
    if (!anchor || !scroller) return;
    const element = contentRef.current?.querySelector(`[data-page="${anchor.page}"]`);
    if (!element) return;
    const rect = element.getBoundingClientRect();
    scroller.scrollLeft += rect.left + anchor.x * rect.width - anchor.clientX;
    scroller.scrollTop += rect.top + anchor.y * rect.height - anchor.clientY;
  }, [zoom]);

  const ready = state.status === "ready";
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || !ready) return;

    let pinch: { distance: number; x: number; y: number; factor: number; anchor: ZoomAnchor | null } | null = null;
    const measure = (touches: TouchList) => ({
      distance: Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY),
      x: (touches[0].clientX + touches[1].clientX) / 2,
      y: (touches[0].clientY + touches[1].clientY) / 2,
    });
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 2) return;
      const start = measure(event.touches);
      if (start.distance > 0) pinch = { ...start, factor: 1, anchor: anchorAt(start.x, start.y) };
    };
    const onTouchMove = (event: TouchEvent) => {
      const content = contentRef.current;
      if (!pinch || !content || event.touches.length !== 2) return;
      if (event.cancelable) event.preventDefault();
      const now = measure(event.touches);
      pinch.factor = clampPdfZoom(zoomRef.current * (now.distance / pinch.distance)) / zoomRef.current;
      if (pinch.anchor) Object.assign(pinch.anchor, { clientX: now.x, clientY: now.y });
      // Scale the drawn pages while the fingers move; redraw sharply afterwards.
      const box = content.getBoundingClientRect();
      if (!content.style.transform) {
        content.style.transformOrigin = `${pinch.x - box.left}px ${pinch.y - box.top}px`;
      }
      content.style.transform = `translate(${now.x - pinch.x}px, ${now.y - pinch.y}px) scale(${pinch.factor})`;
    };
    const onTouchEnd = (event: TouchEvent) => {
      if (!pinch || event.touches.length > 1) return;
      const { factor, anchor } = pinch;
      pinch = null;
      if (contentRef.current) {
        contentRef.current.style.transform = "";
        contentRef.current.style.transformOrigin = "";
      }
      zoomTo(zoomRef.current * factor, anchor);
    };
    const onWheel = (event: WheelEvent) => {
      // Trackpad pinches arrive as Ctrl + wheel.
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoomTo(zoomRef.current * Math.exp(-event.deltaY / 200), anchorAt(event.clientX, event.clientY));
    };
    scroller.addEventListener("touchstart", onTouchStart, { passive: true });
    scroller.addEventListener("touchmove", onTouchMove, { passive: false });
    scroller.addEventListener("touchend", onTouchEnd);
    scroller.addEventListener("touchcancel", onTouchEnd);
    scroller.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      scroller.removeEventListener("touchstart", onTouchStart);
      scroller.removeEventListener("touchmove", onTouchMove);
      scroller.removeEventListener("touchend", onTouchEnd);
      scroller.removeEventListener("touchcancel", onTouchEnd);
      scroller.removeEventListener("wheel", onWheel);
    };
  }, [anchorAt, ready, zoomTo]);

  // Every page fits the reader's width at 100%, portrait and landscape alike.
  const pageWidth = Math.max(0, viewportWidth - PAGE_GAP * 2) * zoom;
  const total = ready ? state.document.numPages : 0;
  const control = "grid size-9 place-items-center rounded-full outline-none transition hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white/70 disabled:opacity-40";

  return (
    <div className={cn("relative h-full min-h-0 w-full min-w-0 bg-surface-2", className)}>
      <div
        ref={scrollRef}
        role="region"
        aria-label={title}
        aria-busy={state.status === "loading"}
        tabIndex={0}
        onScroll={updateCurrentPage}
        onDoubleClick={(event) => zoomTo(zoomRef.current > 1.01 ? 1 : 2.5, anchorAt(event.clientX, event.clientY))}
        className="h-full touch-pan-x touch-pan-y overflow-auto overscroll-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-600"
      >
        {state.status === "ready" && pageWidth > 0 && (
          <div
            ref={contentRef}
            className="flex w-fit min-w-full flex-col items-center"
            style={{ gap: PAGE_GAP, padding: PAGE_GAP, paddingBottom: 72 }}
          >
            {Array.from({ length: total }, (_, index) => (
              <PdfPage
                key={index}
                document={state.document}
                pageNumber={index + 1}
                label={t("page", { page: index + 1, total })}
                firstSize={state.firstSize}
                width={pageWidth}
                scrollRef={scrollRef}
              />
            ))}
          </div>
        )}
      </div>
      {state.status === "loading" && (
        <div role="status" className="pointer-events-none absolute inset-0 grid place-content-center justify-items-center gap-3 text-sm text-slate-500">
          <LoaderCircle className="size-6 animate-spin text-primary-600" aria-hidden="true" />
          <span className="tabular-nums">
            {state.percent === null ? t("loading") : t("loadingPercent", { percent: state.percent })}
          </span>
        </div>
      )}
      {state.status === "error" && (
        <div role="alert" className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-6 text-center text-sm">
          <p className="max-w-xs">{t(state.reason === "password" ? "passwordError" : "loadError")}</p>
          {state.reason === "load" && <Button variant="outline" onClick={onRetry}>{t("retry")}</Button>}
        </div>
      )}
      {ready && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-slate-900/80 p-1 text-[13px] font-semibold tabular-nums text-white shadow-e2 backdrop-blur">
            <span className="px-3 py-1 lg:py-0" aria-live="polite" aria-label={t("page", { page: currentPage, total })}>
              {currentPage} / {total}
            </span>
            <span className="h-5 w-px bg-white/25 max-lg:hidden" aria-hidden="true" />
            <button type="button" data-button-radius="pill" className={cn(control, "max-lg:hidden")} disabled={zoom <= PDF_MIN_ZOOM} aria-label={t("zoomOut")} title={t("zoomOut")} onClick={() => zoomTo(steppedPdfZoom(zoomRef.current, -1))}>
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <button type="button" data-button-radius="pill" className={cn(control, "w-14 max-lg:hidden")} aria-label={t("fitWidth")} title={t("fitWidth")} onClick={() => zoomTo(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" data-button-radius="pill" className={cn(control, "max-lg:hidden")} disabled={zoom >= PDF_MAX_ZOOM} aria-label={t("zoomIn")} title={t("zoomIn")} onClick={() => zoomTo(steppedPdfZoom(zoomRef.current, 1))}>
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** One page: drawn only near the visible area, so long catalogs stay light on phones. */
function PdfPage({ document: pdf, pageNumber, label, firstSize, width, scrollRef }: {
  document: PDFDocumentProxy;
  pageNumber: number;
  label: string;
  firstSize: PdfPageSize;
  width: number;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [near, setNear] = useState(false);
  // Page 1's shape stands in until this page has been read.
  const [size, setSize] = useState(firstSize);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: scrollRef.current,
      rootMargin: "75% 0px",
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, [scrollRef]);

  useEffect(() => {
    if (!near) return;
    let cancelled = false;
    let render: RenderTask | null = null;
    const draw = async () => {
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;
      const natural = page.getViewport({ scale: 1 });
      setSize((current) => current.width === natural.width && current.height === natural.height
        ? current
        : { width: natural.width, height: natural.height });
      const scale = width / natural.width;
      const viewport = page.getViewport({
        scale: scale * pdfCanvasScale(width, natural.height * scale, window.devicePixelRatio),
      });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = "block size-full";
      render = page.render({ canvas, viewport });
      await render.promise;
      if (cancelled) return releaseCanvas(canvas);
      // The previous drawing stays, stretched, until the sharp one replaces it.
      releaseCanvas(canvasRef.current);
      canvasRef.current = canvas;
      hostRef.current?.replaceChildren(canvas);
    };
    const timer = setTimeout(() => {
      draw().catch((error: unknown) => {
        if (!cancelled) console.error(`PDF page ${pageNumber} failed to render`, error);
      });
    }, canvasRef.current ? RENDER_DELAY_MS : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      render?.cancel();
    };
  }, [near, pageNumber, pdf, width]);

  // Give the memory back once the page is far away or the reader closes.
  useEffect(() => {
    if (!near) return;
    return () => {
      releaseCanvas(canvasRef.current);
      canvasRef.current = null;
    };
  }, [near]);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={label}
      data-page={pageNumber}
      className="shrink-0 bg-white shadow-e1"
      style={{ width, height: size.height * (width / size.width) }}
    />
  );
}

/** Safari keeps canvas memory until its size is reset. */
function releaseCanvas(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
  canvas.remove();
}
