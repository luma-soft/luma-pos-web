import type { getCashbookExport } from "@/lib/data/cashbook";
import type { Sheet, SheetRow } from "@/lib/xlsx/workbook";

type CashbookExport = Awaited<ReturnType<typeof getCashbookExport>>;

export type CashbookSheetLabels = {
  title: string;
  scope: string;
  periodText: string;
  period: Record<"opening" | "in" | "out" | "closing", string>;
  columns: string[];
  truncated: string;
  category: (category: string) => string;
  counterparty: (row: CashbookExport["rows"][number]) => string | null;
  fund: (row: CashbookExport["rows"][number]) => string;
  status: (row: CashbookExport["rows"][number]) => string;
};

const timeFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
});

/** The cashbook list as one Excel sheet: the period's four figures, then a line per voucher. */
export function cashbookSheet({ rows, period, truncated }: CashbookExport, labels: CashbookSheetLabels): Sheet {
  const span = labels.columns.length;
  const figure = (key: keyof CashbookSheetLabels["period"]): SheetRow => [
    { value: labels.period[key], style: "cellBold", span: 2 },
    { value: key === "out" ? 0 - period.out : period[key], style: "moneyBold" },
  ];
  return {
    name: labels.title,
    landscape: true,
    columns: [22, 18, 20, 28, 44, 20, 16, 16, 20, 14],
    rows: [
      [{ value: labels.title, style: "title", span }],
      [{ value: `${labels.scope} · ${labels.periodText}`, style: "centerItalic", span }],
      [],
      figure("opening"),
      figure("in"),
      figure("out"),
      figure("closing"),
      [],
      ...(truncated ? [[{ value: labels.truncated, style: "note", span }] satisfies SheetRow] : []),
      labels.columns.map((value) => ({ value, style: "header" })),
      ...rows.map((row): SheetRow => [
        { value: row.code, style: "cell" },
        { value: timeFormat.format(new Date(row.createdAt)), style: "cell" },
        { value: labels.category(row.category), style: "cell" },
        { value: labels.counterparty(row), style: "cell" },
        { value: row.note, style: "cell" },
        { value: labels.fund(row), style: "cell" },
        { value: row.type === "in" ? Number(row.amount) : null, style: "money" },
        { value: row.type === "out" ? Number(row.amount) : null, style: "money" },
        { value: row.byName, style: "cell" },
        { value: labels.status(row), style: "cell" },
      ]),
    ],
  };
}
