/** Tax as a percentage of the taxable amount (two decimals), or null when nothing is taxable. */
export function effectiveTaxRate(order: { subtotal: number | string; discount: number | string; tax: number | string }, priceIncludesTax: boolean) {
  const tax = Number(order.tax);
  const afterDiscount = Math.max(0, Number(order.subtotal) - Number(order.discount));
  const taxable = Math.max(0, afterDiscount - (priceIncludesTax ? tax : 0));
  return taxable > 0 ? Math.round((tax / taxable) * 10_000) / 100 : null;
}
