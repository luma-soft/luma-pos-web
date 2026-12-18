"use server";

import { requireStoreContext } from "@/lib/auth/store-context";
import { getPurchaseEditHistory } from "@/lib/data/inventory";
import { getInternalUseEditHistory } from "@/lib/data/internal-use";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Edit history of an inventory document in the caller's store. */
export async function loadDocumentEditHistory(kind: "purchase" | "internal_use", id: string) {
  if (!UUID.test(id)) return [];
  const context = await requireStoreContext();
  return kind === "purchase"
    ? getPurchaseEditHistory(context.storeId, id)
    : getInternalUseEditHistory(context.storeId, id);
}
