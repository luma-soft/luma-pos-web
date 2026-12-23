/** Taxes a store can record in the other taxes book (S3a-HKD), in the order of the form. */
export const OTHER_TAX_TYPES = ["excise", "resource", "environment", "import_export", "land", "other"] as const;

export type OtherTaxType = (typeof OTHER_TAX_TYPES)[number];

/** Book rows hold free text, so an unknown type shows as it was written. */
export function isOtherTaxType(value: string): value is OtherTaxType {
  return (OTHER_TAX_TYPES as readonly string[]).includes(value);
}
