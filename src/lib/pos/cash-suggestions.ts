/** Round amounts a customer is likely to hand over for a cash total. */
export function cashSuggestions(total: number): number[] {
  if (!(total > 0)) return [];
  const steps = total < 50_000 ? [10_000, 50_000, 100_000] : [50_000, 100_000, 500_000];
  const amounts = steps.map((step) => Math.ceil(total / step) * step);
  return amounts.filter((amount, index) => amount > total && amounts.indexOf(amount) === index);
}
