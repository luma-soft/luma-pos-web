"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Film } from "lucide-react";
import { LumaImage } from "@/components/luma-image";
import { drawPdfFirstPage } from "@/components/media/pdf-document";
import { isPdfFile } from "@/components/media/pdf-viewer-utils";
import type { MediaLibraryItem } from "@/lib/media/library-types";
import { libraryPdfUrls } from "./library-utils";

const FIRST_PAGE_WIDTH = 800;

/** First pages drawn in this visit, by media id; null when a file cannot be drawn. */
const drawnPages = new Map<string, string | null>();
let drawing: Promise<unknown> = Promise.resolve();

/** Tile of a file that is not an image: its first page or an icon, and its name. */
export function LibraryFileTile({ item, canManage }: { item: MediaLibraryItem; canManage: boolean }) {
  const hostRef = useRef<HTMLSpanElement>(null);
  const picture = usePdfFirstPage(item, canManage, hostRef);
  const Icon = item.kind === "video" ? Film : FileText;
  const extension = item.fileName.split(".").pop();
  return (
    <span ref={hostRef} className="flex h-full flex-col bg-surface-2 text-left">
      <span className="relative min-h-0 flex-1">
        {picture ? (
          <>
            <LumaImage
              unoptimized
              fill
              src={picture}
              alt=""
              sizes="(max-width: 640px) 34vw, (max-width: 1024px) 25vw, 17vw"
              containerClassName="absolute inset-0"
              className="object-cover object-top group-hover:scale-[1.02]"
            />
            <span className="absolute left-1.5 top-1.5 rounded bg-slate-950/65 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
              {extension}
            </span>
          </>
        ) : (
          <span className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
            <Icon className="h-8 w-8 stroke-[1.3] sm:h-10 sm:w-10" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">{extension}</span>
          </span>
        )}
      </span>
      <span className="shrink-0 border-t border-border bg-surface px-2 py-1.5 sm:px-2.5 sm:py-2">
        <span title={item.title} className="line-clamp-2 break-words text-[11px] font-medium leading-[1.35] text-foreground sm:text-xs">
          {item.title}
        </span>
      </span>
    </span>
  );
}

/**
 * The stored thumbnail, or page 1 drawn here once: managers save it, so every
 * later visit and the phones get it from the server without opening the PDF.
 */
function usePdfFirstPage(item: MediaLibraryItem, canManage: boolean, hostRef: React.RefObject<HTMLElement | null>) {
  const { mediaId, thumbnailUrl } = item;
  const [drawn, setDrawn] = useState(() => drawnPages.get(mediaId) ?? null);
  const wanted = !thumbnailUrl && canManage && Boolean(mediaId) && item.kind === "document" && isPdfFile(item);
  const urlsRef = useRef<string[]>([]);
  useEffect(() => {
    urlsRef.current = libraryPdfUrls(item);
  }, [item]);

  useEffect(() => {
    const host = hostRef.current;
    if (!wanted || !host || drawnPages.has(mediaId)) return;
    const controller = new AbortController();
    const { signal } = controller;
    const draw = async () => {
      if (signal.aborted) return;
      try {
        const page = await drawPdfFirstPage(urlsRef.current, FIRST_PAGE_WIDTH, signal);
        const url = URL.createObjectURL(page);
        drawnPages.set(mediaId, url);
        if (!signal.aborted) setDrawn(url);
        await fetch(`/api/mobile/library/thumbnail?id=${encodeURIComponent(mediaId)}`, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": page.type },
          body: page,
        });
      } catch {
        // Damaged or protected files keep their icon.
        if (!signal.aborted && !drawnPages.has(mediaId)) drawnPages.set(mediaId, null);
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      // One file at a time: the grid itself loads first.
      drawing = drawing.then(draw);
    });
    observer.observe(host);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [hostRef, mediaId, wanted]);

  return thumbnailUrl ?? drawn;
}
