import { AutoPrint } from "@/components/print/auto-print";
import { Routes } from "@/lib/routes";
import { DeclarationPaper } from "../declaration-paper";
import { loadDeclaration } from "../load-declaration";

export const dynamic = "force-dynamic";

export default async function PrintDeclarationPage({ params }: { params: Promise<{ period: string }> }) {
  const { document } = await loadDeclaration((await params).period);
  return (
    <>
      <style>{"@media print { @page { size: A4 landscape; margin: 10mm; } }"}</style>
      <AutoPrint closeHref={`${Routes.TaxDeclarations}/${document.periodKey}`} printTitle={`to-khai-01-CNKD-${document.periodKey}`} />
      <div className="print-document-root flex min-h-screen items-start justify-center overflow-auto py-8 print:py-0"><DeclarationPaper document={document} /></div>
    </>
  );
}
