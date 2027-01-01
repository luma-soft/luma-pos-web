/** "2027-01-01T09:30" as "01/01/2027 09:30"; empty stays empty. */
export function formatCheckoutTime(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(value ?? "");
  return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}` : "";
}

/**
 * What the closed details box says: the values that change the order, or the
 * names of the fields inside when none is set.
 */
export function checkoutDetailsSummary(
  fields: readonly { label: string; value?: string | null; amount?: number }[],
  formatMoney: (amount: number) => string,
): string {
  const set = fields.flatMap(({ label, value, amount }) =>
    value ? [value] : amount && amount > 0 ? [`${label} ${formatMoney(amount)}`] : []);
  return (set.length > 0 ? set : fields.map(({ label }) => label)).join(" · ");
}
