import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defaultTemplate } from "@/lib/print/template-shared";
import { PrintDoc } from "./print-doc";

function render(size, overrides = {}) {
  return renderToStaticMarkup(createElement(PrintDoc, {
    template: defaultTemplate("order"),
    size,
    title: "Hóa đơn",
    code: "HD001",
    date: "2026-12-04",
    partyLabel: "Khách hàng",
    partyName: "Khách lẻ",
    items: [
      { id: "a", name: "Dây cáp CAT6", unitName: "m", quantity: 20, unitPrice: 9000, total: 180000, note: "Cắt sẵn 2 đoạn 10m" },
      { id: "b", name: "Hạt mạng RJ45", unitName: "Hộp", quantity: 1, unitPrice: 120000, total: 120000 },
    ],
    totals: [],
    grandTotalLabel: "Tổng cộng",
    grandTotal: 300000,
    inWordsLabel: "Bằng chữ",
    note: "Giao trước 9h sáng",
    cols: { product: "Sản phẩm", unit: "ĐVT", qty: "SL", unitPrice: "Đơn giá", discount: "Chiết khấu", lineTotal: "Thành tiền" },
    ...overrides,
  }));
}

for (const size of ["a4", "k80"]) {
  test(`${size} prints the line note under its product and the invoice note`, () => {
    const html = render(size);
    expect(html).toContain("Cắt sẵn 2 đoạn 10m");
    expect(html.indexOf("Dây cáp CAT6")).toBeLessThan(html.indexOf("Cắt sẵn 2 đoạn 10m"));
    expect(html.indexOf("Cắt sẵn 2 đoạn 10m")).toBeLessThan(html.indexOf("Hạt mạng RJ45"));
    expect(html).toContain("Giao trước 9h sáng");
  });
}
