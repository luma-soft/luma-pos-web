import { declarationXml } from "@/lib/accounting/declaration-xml";
import { businessDateKey } from "@/lib/dates/business-date";
import { loadDeclaration } from "../load-declaration";

/** The return as the file the tax portal takes under "Nộp XML". */
export async function GET(_request: Request, { params }: { params: Promise<{ period: string }> }) {
  const { detail, document, ward, xmlProblem, formerTaxCode } = await loadDeclaration((await params).period);
  if (xmlProblem || !ward) return new Response(null, { status: 409 });
  return new Response(declarationXml({ document, ward, formerTaxCode, dueDay: detail.dueDay, today: businessDateKey() }), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="01-CNKD-${document.taxpayer.taxCode}-${document.periodKey}.xml"`,
      "Cache-Control": "no-store",
    },
  });
}
