import { SheetPaper } from "@/components/print/sheet-paper";
import { declarationSheets, type DeclarationDocument } from "@/lib/accounting/declaration-form";

/** The return on paper: the same cells as the Excel file. */
export function DeclarationPaper({ document }: { document: DeclarationDocument }) {
  return <SheetPaper sheets={declarationSheets(document)} />;
}
