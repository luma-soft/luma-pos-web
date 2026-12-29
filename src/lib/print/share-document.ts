import type { PrintDocType } from "@/lib/print/template-shared";

export type ShareablePrintDocType = Extract<PrintDocType, "order" | "quote" | "booking">;

const FILE_PREFIX: Record<PrintDocType, string> = {
  order: "hoa-don",
  quote: "bao-gia",
  booking: "dat-hang",
  purchase: "phieu-nhap",
  return: "phieu-tra-hang",
  receipt: "phieu-thu-chi",
};

export function buildPrintDocumentBaseName(docType: PrintDocType, code: string) {
  const safeCode = code
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "") || "phieu";

  return `${FILE_PREFIX[docType]}-${safeCode}`;
}
