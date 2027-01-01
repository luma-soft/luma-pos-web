import "server-only";

import { getPosData } from "@/lib/data/pos";
import { getEnabledPaymentBankAccounts } from "@/lib/data/payment-bank-accounts";
import { CAMERA_QUOTE_UTILITY_SKUS } from "@/lib/data/camera-quote-constants";
import { getStoreSettings } from "@/lib/data/settings";
import { getPrintTemplatesForDoc } from "@/lib/print/template";
import type { requireStoreContext } from "@/lib/auth/store-context";
import { productCatalogScopeId } from "@/lib/product-catalog";
import { getProductSortPreference } from "@/lib/product-sort-preference-server";
import { getSyncRelayConfig } from "@/lib/sync/config";

type StoreContext = Awaited<ReturnType<typeof requireStoreContext>>;
type PosDataOptions = Pick<NonNullable<Parameters<typeof getPosData>[1]>, "includeProductIds" | "retainedProductIds" | "retainedPriceBookIds">;

/**
 * What POS needs besides the invoice or cart it was opened with. Used by the
 * POS page and by the snapshot every signed-in screen saves for offline
 * selling (offline/snapshot/route.ts), so both open the same screen.
 */
export async function loadPosBootProps(context: StoreContext, options: PosDataOptions = {}) {
  const { storeId, role, userId } = context;
  const sort = await getProductSortPreference(storeId, role);
  const [data, bankAccounts, settings, orderPrintTemplates, quotePrintTemplates, bookingPrintTemplates, returnPrintTemplates] = await Promise.all([
    getPosData(storeId, {
      ...options,
      includeProductSkus: CAMERA_QUOTE_UTILITY_SKUS,
      includeProductCategories: ["Camera giám sát"],
      role,
      userId,
      sort,
    }),
    getEnabledPaymentBankAccounts(storeId),
    getStoreSettings(storeId),
    getPrintTemplatesForDoc(storeId, "order"),
    getPrintTemplatesForDoc(storeId, "quote"),
    getPrintTemplatesForDoc(storeId, "booking"),
    getPrintTemplatesForDoc(storeId, "return"),
  ]);
  return {
    storageScope: productCatalogScopeId(storeId, userId, role),
    storeId,
    syncRelayEnabled: getSyncRelayConfig().enabled,
    canRecoverLegacyOutbox: role === "owner" || role === "manager",
    priceRights: {
      canOverridePrices: role === "owner" || role === "manager",
      maxDiscountPercent: settings.prefs.security.maxDiscountPercent,
    },
    data,
    transferAccounts: bankAccounts.map((account) => ({
      id: account.id,
      bankCode: account.bankCode,
      gateway: account.gateway,
      accountNumber: account.accountNumber,
      accountName: account.accountName,
      isDefault: account.isDefault,
      autoConfirm: account.autoConfirm,
      sepayQuotaReached: account.sepayQuotaReached,
    })),
    orderPrintTemplates,
    quotePrintTemplates,
    bookingPrintTemplates,
    returnPrintTemplates,
    posPrefs: settings.prefs.pos,
    taxPrefs: settings.prefs.tax,
    cameraQuoteSettings: settings.prefs.cameraQuote,
  };
}

export type PosBootProps = Awaited<ReturnType<typeof loadPosBootProps>>;
