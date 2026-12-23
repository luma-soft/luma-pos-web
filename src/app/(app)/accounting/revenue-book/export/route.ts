import { revenueBookSheet } from "@/lib/accounting/daily-revenue-sheet";
import { workbookResponse } from "@/lib/xlsx/workbook";
import { loadRevenueBook, revenueBookFileName } from "../load-revenue-book";

export async function GET(request: Request) {
  const document = await loadRevenueBook(Object.fromEntries(new URL(request.url).searchParams));
  return workbookResponse([revenueBookSheet(document)], `${revenueBookFileName(document)}.xlsx`);
}
