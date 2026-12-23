import type { ComboOption } from "@/components/combobox";
import type { TaxWard } from "@/lib/accounting/tax-wards";

export function wardOption(ward: TaxWard): ComboOption {
  return { value: ward.code, label: `${ward.name}, ${ward.provinceName}`, description: ward.officeName };
}
