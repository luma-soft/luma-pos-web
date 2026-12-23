import { AutoPrint } from "@/components/print/auto-print";
import { SheetPaper } from "@/components/print/sheet-paper";
import { revenueBookSheet } from "@/lib/accounting/daily-revenue-sheet";
import { Routes } from "@/lib/routes";
import type { AccountingSearchParams } from "../../revenue-book-query";
import { loadRevenueBook, revenueBookFileName } from "../load-revenue-book";

export const dynamic = "force-dynamic";

export default async function PrintRevenueBookPage({ searchParams }: { searchParams: Promise<AccountingSearchParams> }) {
  const document = await loadRevenueBook(await searchParams);
  return (
    <>
      <style>{"@media print { @page { size: A4 portrait; margin: 10mm; } }"}</style>
      <AutoPrint closeHref={`${Routes.Accounting}?tab=revenue`} printTitle={revenueBookFileName(document)} />
      <div className="print-document-root mx-auto min-h-screen max-w-[210mm] py-8 print:max-w-none print:py-0"><SheetPaper sheets={[revenueBookSheet(document)]} /></div>
    </>
  );
}
