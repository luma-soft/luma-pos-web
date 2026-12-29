"use server";

import { requireStoreContext } from "@/lib/auth/store-context";
import { getCashbook } from "@/lib/data/cashbook";
import { parsePageSize } from "@/lib/pagination";
import { cashbookQuery, type CashbookSearchParams } from "./cashbook-query";

/** Phone auto load-more for the cashbook: one more page with the same filters. */
export async function loadCashbookPage(params: CashbookSearchParams, page: number) {
  const context = await requireStoreContext();
  const safePage = Number.isInteger(page) && page > 0 ? page : 1;
  return (await getCashbook(context.storeId, { ...cashbookQuery(params).filters, page: safePage, pageSize: parsePageSize(params.size) })).rows;
}
