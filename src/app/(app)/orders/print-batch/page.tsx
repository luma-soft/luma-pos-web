import Link from "next/link";
import { orderDebtEffect } from "@/lib/orders/debt-effect";
import { getTranslations } from "next-intl/server";
import { Routes } from "@/lib/routes";
import { getOrder } from "@/lib/data/orders";
import { readOrderLinePricing } from "@/lib/orders/line-pricing-snapshot";
import { getDefaultSepayBankAccount } from "@/lib/data/payment-bank-accounts";
import { getPrintTemplate, type PaperSize } from "@/lib/print/template";
import { buildPrintPaymentQr, formatPrintPaymentReference, resolvePrintPaymentQrAccount } from "@/lib/print/payment-qr";
import { buildBatchDebtSummaries, type BatchDebtLedgerEntry } from "@/lib/print/batch-debt-summary";
import { getCustomerPartnerDetail } from "@/lib/data/partners";
import { PrintDoc } from "@/components/print/print-doc";
import { shouldShowPrintTax } from "@/lib/print/template-shared";
import { BatchDebtSummary } from "@/components/print/batch-debt-summary";
import { AutoPrint } from "@/components/print/auto-print";
import { requireStoreContext } from "@/lib/auth/store-context";

interface Props {
  searchParams: Promise<{ ids?: string | string[]; size?: string; templateId?: string }>;
}

export default async function PrintBatchPage({ searchParams }: Props) {
  const params = await searchParams;
  const context = await requireStoreContext();
  const t = await getTranslations();

  const ids = (Array.isArray(params.ids) ? params.ids : params.ids ? [params.ids] : [])
    .filter(Boolean);

  const [template, defaultBankAccount] = await Promise.all([
    getPrintTemplate(context.storeId, "order", params.templateId),
    getDefaultSepayBankAccount(context.storeId),
  ]);
  const size: PaperSize = (["a4", "a5", "k80"] as const).includes(params.size as PaperSize)
    ? (params.size as PaperSize)
    : template.paperDefault;

  const orders = (await Promise.all(ids.map((id) => getOrder(context.storeId, id).catch(() => null))))
    .filter((o): o is NonNullable<typeof o> => o !== null && o.status !== "cancelled");

  if (orders.length === 0) {
    return (
      <div className="min-h-screen grid place-items-center text-center p-8">
        <div>
          <p className="text-slate-500 mb-4">{t("orders.batchEmpty")}</p>
          <Link href={Routes.Orders} className="inline-flex min-h-11 min-w-11 items-center justify-center px-4 py-2 rounded-lg bg-primary-600 text-white text-sm font-medium lg:min-h-0 lg:min-w-0">
            ← {t("orders.title")}
          </Link>
        </div>
      </div>
    );
  }

  const invoicePages = orders.map((order) => {
    const total = Number(order.total);
    const paid = Number(order.amountPaid);
    // Same figure as the invoice detail and debt payment screens.
    const remaining = Number(order.amountDue);
    const deductedCredit = Math.max(0, total - paid - remaining);
    const paymentQr = buildPrintPaymentQr({
      enabled: template.options.showPaymentQr,
      alwaysShow: template.options.alwaysShowPaymentQr,
      account: resolvePrintPaymentQrAccount(template.options, defaultBankAccount),
      amount: remaining > 0 ? remaining : undefined,
      reference: formatPrintPaymentReference(template.options.paymentQrContentTemplate, order.code),
      labels: {
        title: t("pos.sepay.title"),
        bank: t("pos.sepay.bank"),
        account: t("pos.sepay.account"),
        name: t("pos.sepay.name"),
        reference: t("pos.sepay.reference"),
      },
    });

    return {
      key: `invoice-${order.id}`,
      content: (
        <PrintDoc
          template={template}
          size={size}
          title={t("print.titles.order")}
          code={order.code}
          date={order.createdAt}
          partyLabel={t("orders.cols.customer")}
          partyName={order.customerName ?? t("orders.walkIn")}
          partyPhone={order.customerPhone}
          projectName={order.projectName}
          deliveryAddress={order.deliveryAddress}
          deliverToLabel={t("print.deliverTo")}
          sellerLabel={t("orders.detail.seller")}
          sellerName={order.sellerName}
          items={order.items.map((i) => ({
            id: i.id,
            name: i.productName,
            variantName: i.productVariantName,
            specs: i.productSpecs,
            unitName: i.unitName,
            quantity: Number(i.quantity),
            ...readOrderLinePricing(i),
            total: Number(i.total),
            note: i.note,
          }))}
          totals={[
            { label: t("pos.subtotal"), value: Number(order.subtotal), kind: "subtotal" },
            ...(template.options.showDiscount ? [{ label: t("pos.discount"), value: Number(order.discount), negative: true, kind: "discount" as const }] : []),
            ...(shouldShowPrintTax(template.options, Number(order.tax)) ? [{ label: t("pos.tax"), value: Number(order.tax), kind: "tax" as const }] : []),
            ...(Number(order.shippingFee) > 0 ? [{ label: t("pos.shipping"), value: Number(order.shippingFee), kind: "shipping" as const }] : []),
          ]}
          grandTotalLabel={t("print.grandTotal")}
          grandTotal={total}
          paymentQr={paymentQr}
          afterTotals={[
            ...(template.options.showDebt ? [{ label: t("print.paid"), value: paid }] : []),
            ...(template.options.showDebt && deductedCredit > 0 ? [{ label: t("print.deductedCredit"), value: deductedCredit }] : []),
            ...(template.options.showDebt && remaining > 0 ? [{ label: t("print.remaining"), value: remaining, bold: true }] : []),
            ...(template.options.showCustomerDebtBalance && order.customerId ? [
              { label: t("print.customerDebtBefore"), value: Number(order.customerDebt ?? 0) - orderDebtEffect(order) },
              { label: t("print.customerDebtAfter"), value: Number(order.customerDebt ?? 0), bold: true },
            ] : []),
          ]}
          inWordsLabel={t("print.inWords")}
          signatures={[t("print.buyerSign"), t("print.delivererSign"), t("print.sellerSign")]}
          signHint={t("print.signHint")}
          note={order.note}
          cols={{
            index: t("print.index"),
            product: t("orders.cols.product"),
            unit: t("orders.cols.unit"),
            qty: t("orders.cols.qty"),
            unitPrice: t("orders.cols.unitPrice"),
            discount: t("orders.cols.discount"),
            lineTotal: t("orders.cols.lineTotal"),
          }}
        />
      ),
    };
  });

  const qrLabels = {
    title: t("pos.sepay.title"),
    bank: t("pos.sepay.bank"),
    account: t("pos.sepay.account"),
    name: t("pos.sepay.name"),
    reference: t("pos.sepay.reference"),
  };
  const summaryCustomerIds = template.options.showBatchDebtSummary
    ? [...orders.reduce((counts, order) => {
        if (order.status === "completed" && order.customerId) {
          counts.set(order.customerId, (counts.get(order.customerId) ?? 0) + 1);
        }
        return counts;
      }, new Map<string, number>())]
        .filter(([, count]) => count >= 2)
        .map(([customerId]) => customerId)
    : [];
  const summaryCustomers = new Map(
    (await Promise.all(
      summaryCustomerIds.map((customerId) => getCustomerPartnerDetail(context.storeId, customerId).catch(() => null)),
    ))
      .filter((customer): customer is NonNullable<typeof customer> => customer !== null)
      .map((customer) => [customer.id, customer]),
  );
  const ledgers = new Map<string, BatchDebtLedgerEntry[]>(
    [...summaryCustomers.values()].map((customer) => [customer.id, customer.debtLedger]),
  );
  const debtSummaries = template.options.showBatchDebtSummary
    ? buildBatchDebtSummaries(orders.map((order) => ({
        id: order.id,
        code: order.code,
        status: order.status,
        customerId: order.customerId,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        createdAt: order.createdAt,
        total: Number(order.total),
        paid: Number(order.amountPaid),
        currentCustomerDebt: Number(order.customerDebt ?? 0),
      })), ledgers)
    : [];
  const debtLabels = {
    title: t("print.debtSummary.title"),
    customer: t("print.debtSummary.customer"),
    phone: t("print.debtSummary.phone"),
    period: t("print.debtSummary.period"),
    printedAt: t("print.debtSummary.printedAt"),
    index: t("print.index"),
    invoicesSection: t("print.debtSummary.invoicesSection"),
    invoice: t("print.debtSummary.invoice"),
    invoiceDate: t("print.debtSummary.invoiceDate"),
    invoiceTotal: t("print.debtSummary.invoiceTotal"),
    paid: t("print.debtSummary.paid"),
    remaining: t("print.debtSummary.remaining"),
    total: t("print.debtSummary.total"),
    movementsSection: t("print.debtSummary.movementsSection"),
    movementCode: t("print.debtSummary.movementCode"),
    movementType: t("print.debtSummary.movementType"),
    movementAmount: t("print.debtSummary.movementAmount"),
    reconciliationSection: t("print.debtSummary.reconciliationSection"),
    openingDebt: t("print.debtSummary.openingDebt"),
    openingCredit: t("print.debtSummary.openingCredit"),
    increases: t("print.debtSummary.increases"),
    decreases: t("print.debtSummary.decreases"),
    currentDebt: t("print.debtSummary.currentDebt"),
    currentCredit: t("print.debtSummary.currentCredit"),
    inWords: t("print.inWords"),
    customerSign: t("print.debtSummary.customerSign"),
    sellerSign: t("print.debtSummary.sellerSign"),
    signHint: t("print.signHint"),
  };
  const printedAt = new Date();
  const debtPages = debtSummaries.map((summary) => {
    const customerCode = summaryCustomers.get(summary.customerId)?.code ?? summary.invoices[0]?.code ?? "";
    const paymentQr = buildPrintPaymentQr({
      enabled: template.options.showPaymentQr,
      alwaysShow: false,
      account: resolvePrintPaymentQrAccount(template.options, defaultBankAccount),
      amount: summary.currentDebt > 0 ? summary.currentDebt : undefined,
      reference: formatPrintPaymentReference(template.options.paymentQrContentTemplate, customerCode),
      labels: qrLabels,
    });
    return {
      key: `debt-${summary.customerId}`,
      content: <BatchDebtSummary template={template} size={size} summary={summary} printedAt={printedAt} labels={debtLabels} paymentQr={paymentQr} />,
    };
  });
  const pages = template.options.batchDebtSummaryPosition === "start"
    ? [...debtPages, ...invoicePages]
    : [...invoicePages, ...debtPages];

  return (
    <>
      <AutoPrint closeHref={Routes.Orders} />
      <div className="print-document-root flex min-h-screen flex-col items-center gap-8 overflow-auto py-4 print:gap-0 print:py-0">
        {pages.map((page, index) => (
          <div key={page.key} className={index < pages.length - 1 ? "break-after-page" : undefined}>
            {page.content}
          </div>
        ))}
      </div>
    </>
  );
}
