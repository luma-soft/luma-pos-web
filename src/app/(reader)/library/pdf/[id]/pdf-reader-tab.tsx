"use client";

import { useLocale, useTranslations } from "next-intl";
import { ArrowDownToLine } from "lucide-react";
import { formatLibraryBytes, libraryItemSizeKnown, libraryPdfUrls } from "@/app/(app)/library/library-utils";
import { PdfViewer } from "@/components/media/pdf-viewer";
import type { MediaLibraryItem } from "@/lib/media/library-types";

export function PdfReaderTab({ item }: { item: MediaLibraryItem }) {
  const t = useTranslations("mediaLibrary");
  const locale = useLocale();
  return (
    <main className="fixed inset-0 flex flex-col bg-surface-2">
      <header className="flex shrink-0 items-center gap-4 border-b border-border bg-surface px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="min-w-0 flex-1">
          <h1 title={item.title} className="truncate text-[15px] font-semibold">{item.title}</h1>
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {item.album}{libraryItemSizeKnown(item) && ` · ${formatLibraryBytes(item.sizeBytes, locale)}`}
          </p>
        </div>
        <a
          href={`/api/mobile/library?open=${encodeURIComponent(item.id)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white transition hover:bg-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
        >
          <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
          {t("download")}
        </a>
      </header>
      <div className="min-h-0 flex-1">
        <PdfViewer autoFocus urls={libraryPdfUrls(item)} title={item.title} sizeBytes={item.sizeBytes} />
      </div>
    </main>
  );
}
