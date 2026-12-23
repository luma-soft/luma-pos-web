import { strToU8, zipSync } from "fflate";

export type CellStyle = "text" | "bold" | "title" | "note" | "header" | "cell" | "cellBold" | "money" | "moneyBold" | "center" | "centerItalic";
export type Cell = { value: string | number | null; style?: CellStyle; /** Columns covered, this one included. */ span?: number };
export type SheetRow = Array<Cell | string | number | null>;

export type Sheet = {
  name: string;
  /** Width of each column in characters. */
  columns: number[];
  rows: SheetRow[];
  landscape?: boolean;
};

const STYLES: CellStyle[] = ["text", "bold", "title", "note", "header", "cell", "cellBold", "money", "moneyBold", "center", "centerItalic"];

// Order of <xf> below follows STYLES. Fonts: 0 normal, 1 bold, 2 title, 3 italic.
const xf = (font: number, border: number, align: string, format = 0) =>
  `<xf numFmtId="${format}" fontId="${font}" fillId="0" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment ${align}/></xf>`;
const LEFT = 'vertical="center" wrapText="1"';
const CENTER = 'horizontal="center" vertical="center" wrapText="1"';
const RIGHT = 'horizontal="right" vertical="center"';
const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4">${[
  "", "<b/>", "<b/>", "<i/>",
].map((mark, index) => `<font>${mark}<sz val="${index === 2 ? 14 : 11}"/><name val="Times New Roman"/><family val="1"/></font>`).join("")}</fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${["left", "right", "top", "bottom"].map((side) => `<${side} style="thin"><color auto="1"/></${side}>`).join("")}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${STYLES.length}">${[
  xf(0, 0, LEFT), xf(1, 0, LEFT), xf(2, 0, CENTER), xf(3, 0, LEFT), xf(1, 1, CENTER), xf(0, 1, LEFT), xf(1, 1, LEFT),
  xf(0, 1, RIGHT, 3), xf(1, 1, RIGHT, 3), xf(1, 0, CENTER), xf(3, 0, CENTER),
].join("")}</cellXfs></styleSheet>`;

/** A small .xlsx writer for printed forms: text, whole amounts, merged cells and borders. */
export function buildWorkbook(sheets: Sheet[]): Uint8Array<ArrayBuffer> {
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet, index) => `<sheet name="${escapeXml(sheet.name.replace(/[\\/?*[\]:]/g, "-").slice(0, 31))}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("")}</sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    "xl/styles.xml": strToU8(STYLES_XML),
  };
  sheets.forEach((sheet, index) => { files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(sheetXml(sheet)); });
  return new Uint8Array(zipSync(files));
}

export function workbookResponse(sheets: Sheet[], fileName: string) {
  return new Response(buildWorkbook(sheets), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}

function sheetXml(sheet: Sheet) {
  const merges: string[] = [];
  const rows = sheet.rows.map((row, rowIndex) => {
    let column = 0;
    const cells: string[] = [];
    for (const entry of row) {
      const cell: Cell = entry !== null && typeof entry === "object" ? entry : { value: entry };
      const span = Math.max(1, cell.span ?? 1);
      const style = STYLES.indexOf(cell.style ?? "text");
      if (span > 1) merges.push(`${reference(column, rowIndex)}:${reference(column + span - 1, rowIndex)}`);
      for (let offset = 0; offset < span; offset += 1) cells.push(cellXml(reference(column + offset, rowIndex), offset === 0 ? cell.value : null, style));
      column += span;
    }
    return `<row r="${rowIndex + 1}">${cells.join("")}</row>`;
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols>${sheet.columns.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join("")}</cols><sheetData>${rows.join("")}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>` : ""}<pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${sheet.landscape ? "landscape" : "portrait"}" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

function cellXml(ref: string, value: string | number | null, style: number) {
  if (value === null || value === "") return `<c r="${ref}" s="${style}"/>`;
  if (typeof value === "number") return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function reference(column: number, row: number) {
  let letters = "";
  for (let value = column + 1; value > 0; value = Math.floor((value - 1) / 26)) letters = String.fromCharCode(65 + (value - 1) % 26) + letters;
  return `${letters}${row + 1}`;
}

function escapeXml(value: string) {
  return value
    // Characters XML 1.0 cannot carry would make Excel refuse the whole file.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
