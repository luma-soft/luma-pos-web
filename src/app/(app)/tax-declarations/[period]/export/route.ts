import { declarationSheets } from "@/lib/accounting/declaration-form";
import { workbookResponse } from "@/lib/xlsx/workbook";
import { loadDeclaration } from "../load-declaration";

export async function GET(_request: Request, { params }: { params: Promise<{ period: string }> }) {
  const { document } = await loadDeclaration((await params).period);
  return workbookResponse(declarationSheets(document), `to-khai-01-CNKD-${document.periodKey}.xlsx`);
}
