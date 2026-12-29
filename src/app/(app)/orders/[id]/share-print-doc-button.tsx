"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants, modalActionSizeClassName } from "@/components/ui/button-variants";
import { sharePrintPage } from "@/lib/print/print-window";
import { buildPrintDocumentBaseName, type ShareablePrintDocType } from "@/lib/print/share-document";
import { cn } from "@/lib/utils";

interface SharePrintDocButtonProps {
  href: string;
  code: string;
  docType: ShareablePrintDocType;
}

export function SharePrintDocButton({ href, code, docType }: SharePrintDocButtonProps) {
  const t = useTranslations();
  return (
    <button
      type="button"
      onClick={() => sharePrintPage(href, buildPrintDocumentBaseName(docType, code))}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), modalActionSizeClassName, "bg-white dark:bg-surface min-w-11 lg:min-w-0")}
    >
      <Share2 className="mr-2 h-4 w-4" />
      {t("print.shareBtn")}
    </button>
  );
}
