"use client";

import { Printer } from "lucide-react";
import { printWindow } from "@/lib/print/print-window";

export function LabelPrintButton({ label, variant = "button" }: { label: string; variant?: "button" | "nav" }) {
  if (variant === "nav") {
    // iOS confirmation toolbar item: accent text, no chrome.
    return (
      <button type="button" onClick={() => printWindow()} className="min-h-11 text-[17px] font-semibold text-ios-accent">
        {label}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => printWindow()}
      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white hover:bg-primary-700 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0"
    >
      <Printer className="h-4 w-4" />
      {label}
    </button>
  );
}
