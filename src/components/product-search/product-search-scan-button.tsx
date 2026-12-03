"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ScanBarcode } from "lucide-react";
import { cn } from "@/lib/utils";
import { BarcodeScannerSheet } from "@/components/barcode-scanner-sheet";

/**
 * Phones: the camera scan button inside a product search field (iOS
 * LumaProductSelectionInlineScanButton) and the scanner it opens.
 */
export function ProductSearchScanButton({
  hidden,
  fullScreen,
  initialOpen,
  onCode,
}: {
  /** Hidden while the field has text (its clear button takes the spot). */
  hidden: boolean;
  fullScreen: boolean;
  initialOpen: boolean;
  onCode: (code: string) => Promise<boolean>;
}) {
  const t = useTranslations("scanner");
  const [open, setOpen] = useState(initialOpen);
  return (
    <>
      {!hidden && (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
            setOpen(true);
          }}
          aria-label={t("open")}
          title={t("open")}
          className={cn(
            "absolute right-0 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center text-ios-accent lg:hidden",
            fullScreen && "max-lg:right-[2px]",
          )}
        >
          <ScanBarcode className="size-[22px]" strokeWidth={2} aria-hidden="true" />
        </button>
      )}
      <BarcodeScannerSheet open={open} onClose={() => setOpen(false)} onCode={onCode} />
    </>
  );
}
