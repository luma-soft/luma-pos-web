"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { LoaderCircle, Minus, Plus } from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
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

async function openPdf(url: string) {
  // The legacy build also runs on the older Safari versions still on phones.
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return pdfjs.getDocument({
    url,
    cMapUrl: "/pdfjs/cmaps/",
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
  });
}

type LoadState =
  | { status: "loading"; percent: number | null }
  | { status: "ready"; document: PDFDocumentProxy; sizes: PdfPageSize[] }
  | { status: "error"; reason: "load" | "password" };

/** Where a point of the document must stay on screen while the zoom changes. */
type ZoomAnchor = { page: number; x: number; y: number; clientX: number; clientY: number };

/**
 * Continuous PDF reader drawn with pdf.js, so it behaves the same on desktop
 * and phones (iOS Safari shows only the first page of an embedded PDF, Android
 * Chrome none). Zoom: buttons, Ctrl/⌘ + wheel, pinch and double tap.
 */
export function PdfViewer({ url, title, sizeBytes = 0, className }: {
  url: string;
  title: string;
  /** Known file size, for the progress shown while the server sends none. */
  sizeBytes?: number;
  className?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  // A new file or a retry starts from a clean reader.
  return (
    <PdfReader
      key={`${url}#${attempt}`}
      url={url}
      title={title}
      sizeBytes={sizeBytes}
      className={className}
      onRetry={() => setAttempt((value) => value + 1)}
    />
  );
}

function PdfReader({ url, title, sizeBytes, className, onRetry }: {
  url: string;
  title: string;
  sizeBytes: number;
  className?: string;
  onRetry: () => void;
}) {
  const t = useTranslations("pdfViewer");
  const [state, setState] = useState<LoadState>({ status: "loading", percent: null });
  const [viewportWidth, setViewportWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [currentPage, setCurrentPage] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(1);
  const anchorRef = useRef<ZoomAnchor | null>(null);

  useEffect(() => {
    let cancelled = false;
    let task: PDFDocumentLoadingTask | null = null;
    void (async () => {
      try {
        task = await openPdf(url);
        if (cancelled) return void task.destroy();
        task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
          const percent = pdfLoadPercent(loaded, total || sizeBytes);
          if (!cancelled) setState((current) => current.status === "loading" ? { status: "loading", percent } : current);
        };
        const pdf = await task.promise;
        const first = (await pdf.getPage(1)).getViewport({ scale: 1 });
        if (cancelled) return;
        // Show page 1 at once; the other pages borrow its size until measured.
        const firstSize = { width: first.width, height: first.height };
        const sizes = Array.from({ length: pdf.numPages }, () => firstSize);
        setState({ status: "ready", document: pdf, sizes });
        const measured = [...sizes];
        for (let index = 1; index < pdf.numPages; index += 1) {
          const { width, height } = (await pdf.getPage(index + 1)).getViewport({ scale: 1 });
          if (cancelled) return;
          measured[index] = { width, height };
        }
        if (measured.some((size) => size.width !== firstSize.width || size.height !== firstSize.height)) {
          setState({ status: "ready", document: pdf, sizes: measured });
        }
      } catch (error) {
        if (cancelled) return;
        const password = error instanceof Error && error.name === "PasswordException";
        setState((current) => current.status === "ready"
          ? current
          : { status: "error", reason: password ? "password" : "load" });
      }
    })();
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [url, sizeBytes]);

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

  // 100% fits the widest page to the reader, so no page ever needs sideways scrolling.
  const widest = ready ? Math.max(...state.sizes.map((size) => size.width)) : 0;
  const fitScale = widest > 0 ? Math.max(0, viewportWidth - PAGE_GAP * 2) / widest : 0;
  const scale = fitScale * zoom;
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
        {state.status === "ready" && scale > 0 && (
          <div
            ref={contentRef}
            className="flex w-fit min-w-full flex-col items-center"
            style={{ gap: PAGE_GAP, padding: PAGE_GAP, paddingBottom: 72 }}
          >
            {state.sizes.map((size, index) => (
              <PdfPage
                key={index}
                document={state.document}
                pageNumber={index + 1}
                label={t("page", { page: index + 1, total })}
                size={size}
                scale={scale}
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
function PdfPage({ document: pdf, pageNumber, label, size, scale, scrollRef }: {
  document: PDFDocumentProxy;
  pageNumber: number;
  label: string;
  size: PdfPageSize;
  scale: number;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [near, setNear] = useState(false);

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
      const css = page.getViewport({ scale });
      const viewport = page.getViewport({ scale: scale * pdfCanvasScale(css.width, css.height, window.devicePixelRatio) });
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
  }, [near, pageNumber, pdf, scale]);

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
      style={{ width: size.width * scale, height: size.height * scale }}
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
