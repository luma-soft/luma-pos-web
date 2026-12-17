import "server-only";
import type { ComponentProps } from "react";
import { notFound } from "next/navigation";
import { Routes } from "@/lib/routes";
import { getProduct, getProductFormOptions } from "@/lib/data/products";
import { getPriceBooks, getPriceOverridesForProducts } from "@/lib/data/price-books";
import { requireStoreContext } from "@/lib/auth/store-context";
import { getPublicMediaConfig } from "@/lib/media/config";
import type { NewProductForm as NewProductFormType } from "../../products/new/product-form";
import { latestVariantMemberId, productToFormInitialValues, resolveProductFormSeed } from "../../products/product-form-values";

/**
 * Data for the product editor modal (?productModal=…), shared by the eager
 * ProductEditorModal and the POS one that loads the form chunk on demand.
 * No client components are imported here, so a page using only the lazy
 * variant does not list the product form in its entry chunks.
 */
export type SP = Record<string, string | undefined>;
export const PRODUCT_MODAL_KEYS = ["productModal", "productId", "copyFrom", "copyGroup", "sameTypeAs", "productKind", "returnTo", "onlineListing", "onlineProductId", "shopeeProductId"] as const;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function loadProductEditor({
  searchParams,
  closeHrefOverride,
  closeNavigation,
  cancelNavigation,
}: {
  searchParams: SP;
  closeHrefOverride?: string;
  closeNavigation?: "back" | "push" | "replace";
  cancelNavigation?: "back" | "push" | "replace";
}) {
  const context = await requireStoreContext();
  const publicMedia = getPublicMediaConfig();
  const modal = searchParams.productModal;
  if (!modal) return null;
  if (!["create", "edit", "copy", "sameType", "groupEdit", "groupAdd", "variants"].includes(modal)) return null;

  // "variants" is the iOS "Biến thể hàng hóa" screen: the group editor limited to its variant sections.
  const managesVariants = modal === "groupEdit" || modal === "variants";
  const editId = modal === "edit" || managesVariants ? searchParams.productId : undefined;
  const copyFrom = modal === "copy" ? searchParams.copyFrom : undefined;
  const sameTypeAs = modal === "sameType" || modal === "groupAdd" ? searchParams.sameTypeAs : undefined;
  const seedId = editId ?? copyFrom ?? sameTypeAs;
  if (seedId && !UUID_RE.test(seedId)) notFound();

  const [options, priceBooks, requestedProduct] = await Promise.all([
    getProductFormOptions(context.storeId),
    getPriceBooks(context.storeId),
    seedId ? getProduct(context.storeId, seedId) : Promise.resolve(null),
  ]);
  if (seedId && !requestedProduct) notFound();
  const seedMode = modal === "copy" ? (searchParams.copyGroup === "1" ? "groupCopy" : "copy") : modal === "sameType" || modal === "groupAdd" ? "groupAdd" : managesVariants ? "groupEdit" : "edit";
  const seedProduct = requestedProduct ? await resolveProductFormSeed(requestedProduct, seedMode, (productId) => getProduct(context.storeId, productId)) : null;
  if (seedId && !seedProduct) notFound();

  const templateId = seedMode === "groupAdd" && seedProduct ? latestVariantMemberId(seedProduct) : undefined;
  const templateProduct = templateId ? await getProduct(context.storeId, templateId) : seedProduct;
  if (seedMode === "groupAdd" && !templateProduct) notFound();
  const priceOverridesByBook = templateProduct ? await getPriceOverridesForProducts(context.storeId, [templateProduct.id]) : {};
  const priceBookPrices = templateProduct
    ? Object.fromEntries(Object.entries(priceOverridesByBook).map(([bookId, prices]) => [bookId, prices[templateProduct.id]]))
    : {};
  const returnTo = safeReturnHref(searchParams.returnTo);
  const closeHref = returnTo ?? closeHrefOverride ?? productModalHref(searchParams, {});
  const effectiveCancelNavigation = cancelNavigation ?? closeNavigation ?? "replace";
  const mode = modal === "edit" || managesVariants ? "edit" : "create";
  const requestedKind = ["product", "service", "combo"].includes(searchParams.productKind ?? "")
    ? searchParams.productKind as "product" | "service" | "combo"
    : "product";
  const initialValues = templateProduct
    ? productToFormInitialValues(templateProduct, seedMode, priceBookPrices)
    : undefined;

  return {
    key: `${modal}-${templateProduct?.id ?? "blank"}`,
    frame: {
      labelledBy: "product-editor-title",
      closeHref: closeHref,
      closeNavigation: effectiveCancelNavigation,
    },
    form: {
      storeId: context.storeId,
      publicMediaBaseUrl: publicMedia.publicBaseUrl,
      mode: mode,
      productId: mode === "edit" ? seedProduct?.id : undefined,
      isVariantChild: Boolean(seedProduct?.parentProductId),
      siblingCount: seedProduct?.siblings.length ?? 0,
      initialValues: initialValues,
      variantGroup: seedProduct?.variantGroup,
      variantTemplateName: seedMode === "groupAdd" ? templateProduct?.name : undefined,
      initialManagedImages: mode === "edit" || seedMode === "copy" || seedMode === "groupCopy" || seedMode === "groupAdd" ? templateProduct?.imageMedia : undefined,
      categories: options.categories,
      brands: options.brands,
      suppliers: options.suppliers,
      priceBooks: priceBooks,
      layout: "modal",
      closeHref: closeHref,
      closeNavigation: closeNavigation,
      cancelNavigation: effectiveCancelNavigation,
      createdProductReturnTo: mode === "create" ? returnTo ?? undefined : undefined,
      creationKind: seedProduct?.productKind ?? requestedKind,
      variantsOnly: modal === "variants",
    } satisfies ComponentProps<typeof NewProductFormType>,
  };
}

export function safeReturnHref(value: string | undefined) {
  const candidate = value?.trim();
  if (!candidate || !candidate.startsWith("/") || candidate.startsWith("//")) return null;
  try {
    const url = new URL(candidate, "http://luma.local");
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export function productModalHref(params: SP, patch: Record<string, string>) {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (!value || PRODUCT_MODAL_KEYS.includes(key as (typeof PRODUCT_MODAL_KEYS)[number])) continue;
    sp.set(key, value);
  }
  sp.set("tab", "products");
  for (const [key, value] of Object.entries(patch)) sp.set(key, value);
  return `${Routes.Inventory}?${sp.toString()}`;
}
