import type { Cell, CellStyle, Sheet } from "@/lib/xlsx/workbook";
import { cn } from "@/lib/utils";

const CLASSES: Record<CellStyle, string> = {
  text: "text-left",
  bold: "text-left font-bold",
  title: "py-2 text-center text-base font-bold",
  note: "text-left italic",
  header: "border border-black text-center font-bold",
  cell: "border border-black text-left",
  cellBold: "border border-black text-left font-bold",
  money: "whitespace-nowrap border border-black text-right tabular-nums",
  moneyBold: "whitespace-nowrap border border-black text-right font-bold tabular-nums",
  center: "text-center font-bold",
  centerItalic: "text-center italic",
};

/** Draws workbook sheets as black-on-white paper, so screen, print and Excel show the same form. */
export function SheetPaper({ sheets }: { sheets: Sheet[] }) {
  return (
    <div className="w-full space-y-6 bg-white font-['Times_New_Roman',Times,serif] text-[13px] leading-snug text-black print:space-y-0">
      {sheets.map((sheet, index) => {
        const width = sheet.columns.reduce((sum, value) => sum + value, 0);
        return (
          <table key={sheet.name} className={cn("w-full table-fixed border-collapse", index > 0 && "print:break-before-page")}>
            <colgroup>{sheet.columns.map((value, column) => <col key={column} style={{ width: `${value / width * 100}%` }} />)}</colgroup>
            <tbody>
              {sheet.rows.map((row, rowIndex) => row.length === 0
                ? <tr key={rowIndex}><td colSpan={sheet.columns.length} className="h-3" /></tr>
                : (
                  <tr key={rowIndex} className="break-inside-avoid">
                    {row.map((entry, column) => {
                      const cell: Cell = entry !== null && typeof entry === "object" ? entry : { value: entry };
                      return (
                        <td key={column} colSpan={cell.span} className={cn("whitespace-pre-wrap break-words px-1.5 py-1 align-middle", CLASSES[cell.style ?? "text"])}>
                          {typeof cell.value === "number" ? cell.value.toLocaleString("vi-VN") : cell.value}
                        </td>
                      );
                    })}
                  </tr>
                ))}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}
