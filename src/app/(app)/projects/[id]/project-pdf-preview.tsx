"use client";

import { useState, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";

import { RowPreviewModal } from "@/components/data-table";
import { PdfViewer } from "@/components/media/pdf-viewer";
import { pdfSourceUrls } from "@/components/media/pdf-viewer-utils";
import { PhoneDocumentHeader, PhoneFileInfoSheet } from "@/components/media/phone-document-chrome";
import { Button } from "@/components/ui/button";
import { ProjectFileInfo } from "./project-file-info";
import type { ProjectMediaItem } from "./project-media-panel";

/** Reads one project PDF: file details beside it on desktop, the full-screen iOS reader on phones. */
export function ProjectPdfPreview({ item, contentUrl, downloadUrl, subtitle, canManage, focusRootRef, onDownload, onClose }: {
  item: ProjectMediaItem;
  contentUrl: string;
  downloadUrl: string;
  subtitle: string;
  canManage: boolean;
  focusRootRef: RefObject<HTMLDivElement | null>;
  onDownload: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("projectMedia");
  const library = useTranslations("mediaLibrary");
  const [infoOpen, setInfoOpen] = useState(false);
  return (
    <RowPreviewModal
      open
      size="full"
      title={<span title={item.fileName}>{item.fileName}</span>}
      subtitle={subtitle}
      closeLabel={t("close")}
      onClose={onClose}
      bodyClassName="overflow-hidden p-0 sm:p-0 max-lg:p-0"
      mobileHeader={
        <PhoneDocumentHeader
          title={item.fileName}
          subtitle={subtitle}
          downloadHref={downloadUrl}
          onClose={onClose}
          onInfo={() => setInfoOpen(true)}
        />
      }
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-xs text-slate-500" title={item.caption ?? undefined}>{item.caption}</p>
          <Button type="button" size="sm" aria-label={t("downloadFile", { fileName: item.fileName })} onClick={onDownload}>
            <Download aria-hidden="true" className="h-4 w-4" />
            {library("download")}
          </Button>
        </div>
      }
    >
      <div ref={focusRootRef} className="flex h-full min-h-0">
        <div className="min-h-0 min-w-0 flex-1">
          <PdfViewer
            key={item.id}
            urls={pdfSourceUrls(item.signedUrl, contentUrl)}
            title={item.fileName}
            sizeBytes={item.sizeBytes}
          />
        </div>
        <aside className="w-72 shrink-0 overflow-y-auto overscroll-contain border-l border-border bg-surface px-4 max-lg:hidden">
          <ProjectFileInfo item={item} canManage={canManage} />
        </aside>
      </div>
      {infoOpen && (
        <PhoneFileInfoSheet onClose={() => setInfoOpen(false)}>
          <div className="px-ios-inset pb-4">
            {item.caption && <p className="py-3 text-[15px]">{item.caption}</p>}
            <ProjectFileInfo item={item} canManage={canManage} />
          </div>
        </PhoneFileInfoSheet>
      )}
    </RowPreviewModal>
  );
}
