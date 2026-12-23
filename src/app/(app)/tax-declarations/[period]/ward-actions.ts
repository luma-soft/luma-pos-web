"use server";

import type { ComboOption } from "@/components/combobox";
import { searchTaxWards } from "@/lib/accounting/tax-wards";
import { requireStoreRole } from "@/lib/auth/store-context";
import { wardOption } from "./ward-option";

/** The catalogue has over 3,000 wards, so the picker asks for the few that match. */
export async function findWardOptions(query: string): Promise<ComboOption[]> {
  await requireStoreRole(["owner", "manager"]);
  return searchTaxWards(String(query).slice(0, 80)).map(wardOption);
}
