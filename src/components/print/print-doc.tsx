import { formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { moneyToWords, printNoteVisible, printOptionApplies, resolveLineDiscountColumns, resolveSignaturePositions, shouldShowPrintTax, typographyForPaper, type PaperSize, type PrintTemplate } from "@/lib/print/template-shared";
import { isPrintRichTextEmpty, sanitizePrintRichText } from "@/lib/print/rich-text";
import { productLineDisplayName } from "@/lib/products/variant-presentation";

export interface PrintLine {
  id: string;
  name: string;
  variantName?: string | null;
  specs?: unknown;
  sku?: string | null;
  unitName: string;
  quantity: number;
  unitPrice: number;
  discount?: number;
  lineDiscountMode?: "pct" | "vnd";
  lineDiscountValue?: number;
  total: number;
  /** Line note typed at the POS. */
  note?: string | null;
}

function printLineDisplayName(item: PrintLine) {
  return productLineDisplayName({
    productName: item.name,
    productVariantName: item.variantName,
    productSpecs: item.specs,
  });
}

export interface PrintTotalRow {
  label: string;
  value: number;
  kind?: "subtotal" | "discount" | "tax" | "shipping" | "other";
  ratePercent?: number;
  bold?: boolean;
  negative?: boolean;
}

function lineDiscountPercent(item: PrintLine) {
  if (item.lineDiscountMode === "pct" && Number.isFinite(item.lineDiscountValue)) {
    return `${formatNumber(Number(item.lineDiscountValue))}%`;
  }
  const gross = item.unitPrice * item.quantity;
  if (gross <= 0) return "—";
  return `${formatNumber((Number(item.discount ?? 0) / gross) * 100)}%`;
}

/** "Tạm tính" chỉ có nghĩa khi có khoản điều chỉnh (giảm giá, VAT, phí…) đi kèm. */
function withoutRedundantSubtotal(row: PrintTotalRow, _index: number, rows: PrintTotalRow[]) {
  if (row.kind !== "subtotal") return true;
  return rows.some((item) => item.kind !== "subtotal" && Number(item.value) !== 0);
}

function printTotalLabel(row: PrintTotalRow, totals: PrintTotalRow[], taxLabel = "") {
  if (row.kind !== "tax") return row.label;
  const label = taxLabel.trim() || row.label;
  const subtotal = totals.find((item) => item.kind === "subtotal")?.value ?? 0;
  const discount = totals.find((item) => item.kind === "discount")?.value ?? 0;
  const taxableAmount = Math.max(0, subtotal - discount);
  const inferredRate = taxableAmount > 0 ? (row.value / taxableAmount) * 100 : 0;
  const rate = Number.isFinite(row.ratePercent) ? Number(row.ratePercent) : inferredRate;
  const roundedRate = Math.round(rate * 100) / 100;
  return roundedRate > 0 ? `${label} (${formatNumber(roundedRate)}%)` : label;
}

export interface PrintDocProps {
  template: PrintTemplate;
  size: PaperSize;
  title: string;
  code: string;
  date: Date | string;
  partyLabel: string;       // "Khách hàng" / "Nhà cung cấp"
  partyName: string;
  partyPhone?: string | null;
  partyAddress?: string | null;
  projectName?: string | null;
  deliveryAddress?: string | null;
  deliverToLabel?: string;
  sellerLabel?: string;
  sellerName?: string | null;
  items: PrintLine[];
  totals: PrintTotalRow[];   // các dòng dưới bảng (tạm tính, giảm, ship…)
  grandTotalLabel: string;
  grandTotal: number;
  afterTotals?: PrintTotalRow[]; // đã trả / còn lại…
  paymentQr?: {
    title: string;
    qrImageUrl: string;
    bankLabel: string;
    accountLabel: string;
    nameLabel: string;
    referenceLabel: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    reference: string;
  } | null;
  inWordsLabel: string;
  signatures?: [string, string, string]; // [trái, giữa, phải]
  signHint?: string;
  note?: string | null;
  noteLabel?: string;
  /** nhãn cột */
  cols: { index?: string; product: string; unit: string; qty: string; unitPrice: string; discount?: string; discountPercent?: string; discountAmount?: string; lineTotal: string };
}

export function PrintDoc(p: PrintDocProps) {
  const t = p.template;
  if (p.size === "k80") return <K80Doc {...p} />;
  const ty = t.options.typography ?? typographyForPaper(p.size);

  const isA4 = p.size === "a4";
  const configuredSignatures = p.signatures && [
    t.options.signatureLeftLabel?.trim() || p.signatures[0],
    t.options.signatureMiddleLabel?.trim() || p.signatures[1],
    t.options.signatureRightLabel?.trim() || p.signatures[2],
  ];
  const signaturePositions = resolveSignaturePositions(t.options);
  const signatures = configuredSignatures && [
    ...(signaturePositions.showLeft ? [configuredSignatures[0]] : []),
    ...(isA4 && signaturePositions.showMiddle ? [configuredSignatures[1]] : []),
    ...(signaturePositions.showRight ? [configuredSignatures[2]] : []),
  ];
  const lineDiscountColumns = resolveLineDiscountColumns(t.options);
  const showLineDiscountPercent = lineDiscountColumns.showPercent;
  const showLineDiscountAmount = lineDiscountColumns.showAmount;
  const showLineDiscount = showLineDiscountPercent || showLineDiscountAmount;
  const isMoneyReceipt = t.docType === "receipt";
  const visibleTotals = p.totals.filter((row) => {
    if (row.kind === "discount") return t.options.showDiscount;
    if (row.kind === "tax") return shouldShowPrintTax(t.options, row.value);
    return true;
  }).filter(withoutRedundantSubtotal);
  const qrTitle = t.options.paymentQrTitle?.trim() || (t.docType !== "order" ? p.paymentQr?.title : "");
  const footerHtml = sanitizePrintRichText(t.footerNote);
  return (
    <div
      className={
        isA4
          ? "print-document print-document--a4 bg-white text-black w-[794px] min-h-[1000px] p-12 text-[13px] shadow-lg print:shadow-none"
          : "print-document print-document--a5 bg-white text-black w-[559px] min-h-[794px] p-10 text-[13px] shadow-lg print:shadow-none"
      }
    >
      {/* header */}
      <div className="flex justify-between border-b-2 border-black pb-3">
        <div>
          <div className="font-bold" style={{ fontSize: ty.storeName }}>{t.storeName || "—"}</div>
          <div className="text-slate-600" style={{ fontSize: ty.storeInfo }}>
            {t.storeAddress}
            {t.storePhone && <><br />ĐT: {t.storePhone}</>}
            {t.storeTaxCode && <> · MST: {t.storeTaxCode}</>}
          </div>
        </div>
        <div className="text-right">
          <div className="font-bold" style={{ fontSize: ty.documentTitle }}>{p.title}</div>
          <div className="text-slate-600" style={{ fontSize: ty.documentMeta }}>
            Số: <b>{p.code}</b><br />
            Ngày: {formatDate(p.date)}
          </div>
        </div>
      </div>

      {/* party */}
      <div className="my-3 flex justify-between" style={{ fontSize: ty.customer }}>
        <div>
          <b>{p.partyLabel}:</b> {p.partyName}
          {p.partyAddress && <><br /><b>Địa chỉ:</b> {p.partyAddress}</>}
          {t.options.showPartyPhone !== false && p.partyPhone && <> — {p.partyPhone}</>}
          {t.options.showProject && p.projectName && <><br /><b>Công trình:</b> {p.projectName}</>}
          {t.options.showDeliveryAddress !== false && p.deliveryAddress && <><br /><b>{p.deliverToLabel ?? "Giao đến"}:</b> {p.deliveryAddress}</>}
        </div>
        {t.options.showSeller && p.sellerName && (
          <div className="text-right"><b>{p.sellerLabel ?? "Người lập"}:</b> {p.sellerName}</div>
        )}
      </div>

      {/* items */}
      {!isMoneyReceipt && <table className="print-line-items w-full border-collapse" style={{ fontSize: ty.tableHeader }}>
        <thead>
          <tr className="bg-slate-100">
            <th className="w-9 border border-slate-400 px-1 py-1.5 text-center">{p.cols.index ?? "STT"}</th>
            <th className="border border-slate-400 px-2 py-1.5 text-left">{p.cols.product}</th>
            <th className="border border-slate-400 px-2 py-1.5">{p.cols.unit}</th>
            <th className="border border-slate-400 px-2 py-1.5">{p.cols.qty}</th>
            <th className="border border-slate-400 px-2 py-1.5 text-right">{p.cols.unitPrice}</th>
            {showLineDiscountPercent && <th className="border border-slate-400 px-2 py-1.5 text-right">{p.cols.discountPercent ?? "% CK"}</th>}
            {showLineDiscountAmount && <th className="border border-slate-400 px-2 py-1.5 text-right">{p.cols.discountAmount ?? "Tiền CK"}</th>}
            <th className="border border-slate-400 px-2 py-1.5 text-right">{p.cols.lineTotal}</th>
          </tr>
        </thead>
        <tbody>
          {p.items.map((i, index) => (
          <tr key={i.id} className="break-inside-avoid">
              <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums">{index + 1}</td>
              <td className="border border-slate-400 px-2 py-1.5">
                <span style={{ fontSize: ty.productName }}>{printLineDisplayName(i)}</span>
                {t.options.showSku && i.sku && <span className="text-slate-500" style={{ fontSize: ty.productMeta }}> ({i.sku})</span>}
                {printNoteVisible(t.docType, t.options, "line") && i.note && <div className="whitespace-pre-wrap break-words italic text-slate-600" style={{ fontSize: ty.productMeta }}>{i.note}</div>}
              </td>
              <td className="border border-slate-400 px-2 py-1.5 text-center">{i.unitName}</td>
              <td className="border border-slate-400 px-2 py-1.5 text-center">{formatNumber(i.quantity)}</td>
              <td className="border border-slate-400 px-2 py-1.5 text-right">{formatNumber(showLineDiscount || i.quantity <= 0 ? i.unitPrice : i.total / i.quantity)}</td>
              {showLineDiscountPercent && <td className="border border-slate-400 px-2 py-1.5 text-right">{Number(i.discount ?? 0) > 0 ? lineDiscountPercent(i) : "—"}</td>}
              {showLineDiscountAmount && <td className="border border-slate-400 px-2 py-1.5 text-right">{Number(i.discount ?? 0) > 0 ? formatNumber(Number(i.discount)) : "—"}</td>}
              <td className="border border-slate-400 px-2 py-1.5 text-right">{formatNumber(i.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>}

      {/* totals */}
      <div className="mt-3 flex justify-end break-inside-avoid" style={{ fontSize: ty.numbers }}>
        <table className={isA4 ? "w-[300px]" : "w-[260px]"}>
          <tbody>
            {!isMoneyReceipt && visibleTotals.map((r) => (
              <tr key={r.label}>
                <td className="py-0.5 text-slate-600">{printTotalLabel(r, p.totals, t.options.taxLabel)}</td>
                <td className="text-right">{r.negative ? "− " : ""}{formatNumber(r.value)}</td>
              </tr>
            ))}
            <tr style={{ fontSize: ty.grandTotal }}>
              <td className="py-1 font-bold">{p.grandTotalLabel}</td>
              <td className="text-right font-bold">{formatCurrency(p.grandTotal)}</td>
            </tr>
            {!isMoneyReceipt && (p.afterTotals ?? []).map((r) => (
              <tr key={r.label} className={r.bold ? "font-bold" : ""}>
                <td className="py-0.5 text-slate-600">{r.label}</td>
                <td className="text-right">{formatNumber(r.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {t.options.showInWords && (
        <div className="mt-2 italic text-slate-600 break-inside-avoid" style={{ fontSize: ty.inWords }}>
          {p.inWordsLabel}: {moneyToWords(p.grandTotal)}.
        </div>
      )}

      {printOptionApplies(t.docType, "showPaymentQr") && t.options.showPaymentQr && p.paymentQr && (
        <div className="mt-3 flex gap-3 rounded border border-slate-300 p-2 break-inside-avoid" style={{ fontSize: ty.qrInfo ?? ty.paymentInfo }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.paymentQr.qrImageUrl} alt={p.paymentQr.title} style={{ width: Math.max(64, Math.min(320, t.options.paymentQrSize ?? (isA4 ? 112 : 80))), height: Math.max(64, Math.min(320, t.options.paymentQrSize ?? (isA4 ? 112 : 80))) }} className="object-contain" />
          <div className="min-w-0 flex-1">
            {qrTitle && <div className="font-bold">{qrTitle}</div>}
            {t.options.showPaymentQrBank !== false && <div>{p.paymentQr.bankLabel}: <b>{p.paymentQr.bankName}</b></div>}
            {t.options.showPaymentQrAccountNumber !== false && <div>{p.paymentQr.accountLabel}: <b className="font-mono">{p.paymentQr.accountNumber}</b></div>}
            {t.options.showPaymentQrAccountName !== false && <div>{p.paymentQr.nameLabel}: <b>{p.paymentQr.accountName}</b></div>}
            {t.options.showPaymentQrReference !== false && <div>{p.paymentQr.referenceLabel}: <b className="font-mono">{p.paymentQr.reference}</b></div>}
          </div>
        </div>
      )}

      {printNoteVisible(t.docType, t.options, "order") && p.note && <div className="mt-2 break-inside-avoid" style={{ fontSize: ty.inWords }}><b>{p.noteLabel ?? "Ghi chú"}:</b> {p.note}</div>}

      {signatures && signatures.length > 0 && (
        <div className={`flex justify-between text-center break-inside-avoid ${isA4 ? "mt-14" : "mt-8"}`} style={{ fontSize: ty.signatures }}>
          {signatures.map((s) => (
            <div key={s}><b>{s}</b><br /><i className="text-slate-500" style={{ fontSize: ty.signatures }}>{p.signHint ?? "(ký, họ tên)"}</i></div>
          ))}
        </div>
      )}

      {!isPrintRichTextEmpty(footerHtml) && (
        <div
          className={`print-rich-text mt-6 whitespace-pre-wrap border-t border-dashed border-slate-400 pt-2 text-slate-500 break-inside-avoid [&_h3]:text-[1.15em] [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-0.5 [&_ul]:list-disc [&_ul]:pl-5 ${isA4 ? "" : "mt-5"}`}
          style={{ fontSize: ty.footer }}
          dangerouslySetInnerHTML={{ __html: footerHtml }}
        />
      )}
    </div>
  );
}

function K80Doc(p: PrintDocProps) {
  const t = p.template;
  const ty = t.options.typography ?? typographyForPaper("k80");
  const isMoneyReceipt = t.docType === "receipt";
  const { showPercent: showLineDiscountPercent, showAmount: showLineDiscountAmount } = resolveLineDiscountColumns(t.options);
  const visibleTotals = p.totals.filter((row) => {
    if (row.kind === "discount") return t.options.showDiscount;
    if (row.kind === "tax") return shouldShowPrintTax(t.options, row.value);
    return true;
  }).filter(withoutRedundantSubtotal);
  const qrTitle = t.options.paymentQrTitle?.trim() || (t.docType !== "order" ? p.paymentQr?.title : "");
  const footerHtml = sanitizePrintRichText(t.footerNote);
  return (
    <div className="print-document w-[302px] bg-white px-3 pb-10 pt-4 font-mono leading-[1.45] text-black shadow-lg print:shadow-none" style={{ fontSize: ty.customer }}>
      <header className="text-center">
        <div className="font-black uppercase tracking-tight" style={{ fontSize: ty.storeName }}>{t.storeName || "—"}</div>
        {t.storeAddress && <div className="mt-1 leading-snug" style={{ fontSize: ty.storeInfo }}>{t.storeAddress}</div>}
        {t.storePhone && <div style={{ fontSize: ty.storeInfo }}>ĐT: {t.storePhone}</div>}
        {t.storeTaxCode && <div style={{ fontSize: ty.storeInfo }}>MST: {t.storeTaxCode}</div>}
      </header>

      <div className="my-3 border-y-2 border-black py-1.5 text-center">
        <div className="font-black uppercase tracking-wide" style={{ fontSize: ty.documentTitle }}>{p.title}</div>
        <div className="mt-0.5 font-bold" style={{ fontSize: ty.documentMeta }}>{p.code}</div>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5" style={{ fontSize: ty.customer }}>
        <div><span className="text-slate-600">Ngày:</span> {formatDate(p.date)}</div>
        {t.options.showSeller && p.sellerName && <div className="truncate text-right"><span className="text-slate-600">NV:</span> {p.sellerName}</div>}
        <div className="col-span-2 truncate"><span className="text-slate-600">{p.partyLabel}:</span> <span className="font-bold">{p.partyName}</span>{t.options.showPartyPhone !== false && p.partyPhone ? ` · ${p.partyPhone}` : ""}</div>
        {p.partyAddress && <div className="col-span-2"><span className="text-slate-600">Địa chỉ:</span> {p.partyAddress}</div>}
        {t.options.showProject && p.projectName && <div className="col-span-2 truncate"><span className="text-slate-600">Công trình:</span> {p.projectName}</div>}
        {t.options.showDeliveryAddress !== false && p.deliveryAddress && <div className="col-span-2"><span className="text-slate-600">{p.deliverToLabel ?? "Giao đến"}:</span> {p.deliveryAddress}</div>}
      </div>

      {!isMoneyReceipt && <table className="print-line-items mt-3 w-full table-fixed border-collapse leading-tight" style={{ fontSize: ty.tableHeader }}>
        <colgroup>
          <col className="w-[70%]" />
          <col className="w-[30%]" />
        </colgroup>
        <thead>
          <tr className="border-t-2 border-black">
            <th colSpan={2} className="pt-1.5 pb-0 text-left">{p.cols.product}</th>
          </tr>
          <tr className="border-b-2 border-black">
            <th className="py-1.5 pr-1 text-left">{p.cols.qty} × {p.cols.unitPrice}</th>
            <th className="py-1.5 pl-0.5 text-right">{p.cols.lineTotal}</th>
          </tr>
        </thead>
        {p.items.map((i) => {
          const quantityAndUnit = [formatNumber(i.quantity), i.unitName.trim()].filter(Boolean).join(" ");
          const unitPrice = formatNumber(showLineDiscountPercent || showLineDiscountAmount || i.quantity <= 0 ? i.unitPrice : i.total / i.quantity);

          return (
            <tbody key={i.id} className="break-inside-avoid">
              <tr>
                <td colSpan={2} className="pt-1.5 pb-0 align-top">
                  <div className="break-words font-bold leading-snug" style={{ fontSize: ty.productName }}>{printLineDisplayName(i)}</div>
                  {t.options.showSku && i.sku && <div className="mt-0.5 text-slate-600" style={{ fontSize: ty.productMeta }}>{i.sku}</div>}
                  {printNoteVisible(t.docType, t.options, "line") && i.note && <div className="mt-0.5 whitespace-pre-wrap break-words italic text-slate-700" style={{ fontSize: ty.productMeta }}>{i.note}</div>}
                  {(showLineDiscountPercent || showLineDiscountAmount) && Number(i.discount ?? 0) > 0 && (
                    <div className="mt-0.5 text-slate-700" style={{ fontSize: ty.productMeta }}>
                      {p.cols.discount ?? "Giảm giá"}: {[
                        showLineDiscountPercent ? lineDiscountPercent(i) : "",
                        showLineDiscountAmount ? `−${formatNumber(Number(i.discount))}` : "",
                      ].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </td>
              </tr>
              <tr className="border-b border-dashed border-slate-400">
                <td className="pt-0.5 pb-1.5 pr-1 align-top tabular-nums whitespace-nowrap">{quantityAndUnit} × {unitPrice}</td>
                <td className="pt-0.5 pb-1.5 pl-0.5 text-right align-top font-bold tabular-nums whitespace-nowrap">{formatNumber(i.total)}</td>
              </tr>
            </tbody>
          );
        })}
      </table>}

      <section className="mt-2 border-y-2 border-black py-1.5" style={{ fontSize: ty.numbers }}>
        {!isMoneyReceipt && visibleTotals.map((r) => (
          <div key={r.label} className="flex justify-between gap-3 py-0.5">
            <span className="text-slate-700">{printTotalLabel(r, p.totals, t.options.taxLabel)}</span>
            <span>{r.negative ? "−" : ""}{formatNumber(r.value)}</span>
          </div>
        ))}
        <div className="mt-1 flex items-baseline justify-between gap-3 border-t border-black pt-1.5 font-black" style={{ fontSize: ty.grandTotal }}>
          <span>{p.grandTotalLabel}</span>
          <span className="shrink-0">{formatCurrency(p.grandTotal)}</span>
        </div>
        {!isMoneyReceipt && (p.afterTotals ?? []).map((r) => (
          <div key={r.label} className={`flex justify-between gap-3 py-0.5 ${r.bold ? "font-bold" : ""}`}>
            <span className="text-slate-700">{r.label}</span>
            <span>{formatNumber(r.value)}</span>
          </div>
        ))}
      </section>

      {t.options.showInWords && (
        <div className="mt-2 italic leading-snug" style={{ fontSize: ty.inWords }}><span className="not-italic font-bold">{p.inWordsLabel}:</span> {moneyToWords(p.grandTotal)}.</div>
      )}
      {printNoteVisible(t.docType, t.options, "order") && p.note && <div className="mt-2 border-t border-dashed border-slate-400 pt-2" style={{ fontSize: ty.inWords }}><span className="font-bold">{p.noteLabel ?? "Ghi chú"}:</span> {p.note}</div>}
      {printOptionApplies(t.docType, "showPaymentQr") && t.options.showPaymentQr && p.paymentQr && (
        <>
          <div className="mt-3 border-t-2 border-dashed border-black pt-2 text-center" style={{ fontSize: ty.qrInfo ?? ty.paymentInfo }}>
            {qrTitle && <div className="font-bold uppercase">{qrTitle}</div>}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.paymentQr.qrImageUrl} alt={p.paymentQr.title} style={{ width: Math.max(64, Math.min(220, t.options.paymentQrSize ?? 128)), height: Math.max(64, Math.min(220, t.options.paymentQrSize ?? 128)) }} className="mx-auto my-1 object-contain" />
            {t.options.showPaymentQrBank !== false && <div>{p.paymentQr.bankLabel}: <b>{p.paymentQr.bankName}</b></div>}
            {t.options.showPaymentQrAccountNumber !== false && <div>{p.paymentQr.accountLabel}: <b>{p.paymentQr.accountNumber}</b></div>}
            {t.options.showPaymentQrAccountName !== false && <div>{p.paymentQr.nameLabel}: <b>{p.paymentQr.accountName}</b></div>}
            {t.options.showPaymentQrReference !== false && <div className="text-slate-700">{p.paymentQr.referenceLabel}: {p.paymentQr.reference}</div>}
          </div>
        </>
      )}
      {!isPrintRichTextEmpty(footerHtml) && (
        <div
          className="print-rich-text mt-3 whitespace-pre-wrap border-t border-dashed border-slate-400 pt-2 leading-snug [&_h3]:text-[1.1em] [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-4 [&_p]:my-0.5 [&_ul]:list-disc [&_ul]:pl-4"
          style={{ fontSize: ty.footer }}
          dangerouslySetInnerHTML={{ __html: footerHtml }}
        />
      )}
    </div>
  );
}
