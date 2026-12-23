import { readSource } from "../../../test-support/read-source.mjs";
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";

const detailPage = readSource("./[id]/page.tsx", import.meta.url);
const editPage = readSource("./[id]/edit/page.tsx", import.meta.url);
const newPage = readSource("./new/page.tsx", import.meta.url);
const routes = readSource("../../../lib/routes.ts", import.meta.url);
const aiActions = readSource("../../../lib/ai/actions.ts", import.meta.url);
const productForm = readSource("./new/product-form.tsx", import.meta.url);
const productModalFrame = readSource("../../../components/product-modal-frame.tsx", import.meta.url);
// The product editor modal lives in its own modules (the POS loads the form lazily).
const productsModal = [
  "../inventory/tabs/products.tsx",
  "../inventory/tabs/product-editor-modal.tsx",
  "../inventory/tabs/product-editor-data.ts",
].map((file) => readSource(file, import.meta.url)).join("\n");
const productsTable = readSource("../inventory/tabs/products-table.tsx", import.meta.url);
const interceptedDetailPage = readSource("../@productModal/(.)products/[id]/page.tsx", import.meta.url);
const productDetailDialog = readSource("../../../components/product-detail-dialog.tsx", import.meta.url);
const productActions = readSource("../../../lib/actions/products.ts", import.meta.url);
const productVariantActions = readSource("../../../lib/actions/product-variants.ts", import.meta.url);
const appDataSyncProvider = readSource("../../../components/app-data-sync-provider.tsx", import.meta.url);
const deferredAppRouteRefresh = readSource("../../../lib/sync/deferred-app-route-refresh.ts", import.meta.url);

test("hard-loaded product detail keeps the detail inside a dialog", () => {
  expect(detailPage).toContain("<ProductDetailDialog");
  expect(detailPage).not.toContain('surface="page"');
  expect(existsSync(new URL("../@productModal/products/[id]/page.tsx", import.meta.url))).toBe(false);
});

test("a hard-loaded product detail is the page itself: it neither moves the page nor slides in", () => {
  expect(productModalFrame.match(/pushUnderlay\(ownerRef\.current, dialog\);/g)?.length).toBe(2);
  expect(productModalFrame).not.toContain("pushUnderlay(ownerRef.current);");
  expect(productModalFrame).toContain('if (!isRouteScreen(dialog)) dialog?.classList.add("ios-push-in");');
});

test("product detail and editor occupy one modal surface", () => {
  for (const page of [detailPage, interceptedDetailPage]) {
    const editorBranch = page.indexOf('if (query.edit === "1")');
    expect(editorBranch).toBeGreaterThan(-1);
    expect(editorBranch).toBeLessThan(page.indexOf("<ProductDetailDialog"));
    expect(page.match(/<ProductEditorModal/g)?.length).toBe(1);
  }
  expect(productsModal).toContain("<ProductModalFrame");
  expect(productDetailDialog).toContain("<ProductModalFrame");
  expect(productsModal).not.toContain('className="fixed inset-0 z-[100]');
});

test("parallel modal route loading does not render the app page skeleton beside the page", () => {
  for (const slot of ["productModal", "orderModal", "purchaseModal", "projectModal"]) {
    const loadingPath = new URL(`../@${slot}/loading.tsx`, import.meta.url);
    expect(existsSync(loadingPath)).toBe(true);

    const loading = readFileSync(loadingPath, "utf8");
    expect(loading).toContain("Loading()");
    // The order slot shows its own modal frame while an order loads.
    if (slot === "orderModal") expect(loading).toMatch(/return\s+<OrderDetailPending\s*\/>;/);
    else expect(loading).toMatch(/return\s+null\s*;/);
  }
});

test("editing from detail adds a history entry and cancel returns to detail", () => {
  const editActionStart = productsTable.indexOf('label={t("products.actions.edit")}');
  const editAction = productsTable.slice(
    editActionStart,
    productsTable.indexOf('tone="primary"', editActionStart),
  );
  expect(editAction).toContain('?edit=1`');
  // A prefetched `?edit=1` is cached as the detail view, so the click would keep the detail.
  expect(editAction).toContain("prefetch={false}");
  expect(editAction).not.toContain("replace=");
  expect(interceptedDetailPage).toContain('cancelNavigation="back"');
  expect(interceptedDetailPage).toContain('closeNavigation="back"');
  expect(detailPage).toContain("closeHrefOverride={productEditorCloseHref(id)}");
});

test("legacy product edit and create pages redirect into inventory modals", () => {
  expect(editPage).toContain("redirect(");
  expect(editPage).toContain('productModal: "edit"');
  expect(newPage).toContain("redirect(");
  expect(newPage).toContain('productModal: "create"');
});

test("internal product form links target modal URLs without a legacy page hop", () => {
  expect(routes).not.toContain('ProductNew: "/products/new"');
  expect(routes).not.toContain('productEdit: (id: string) => `/products/${id}/edit`');
  expect(aiActions).not.toContain('href: "/products/new?source=ai-preview"');
  expect(aiActions).not.toContain('`/products/${productId}/edit?source=ai-preview`');
});

test("product save refreshes only when the editor stays open", () => {
  const saveValues = productForm.slice(
    productForm.indexOf("async function saveValues"),
    productForm.indexOf("function resetForNextProduct"),
  );
  const refreshCount = saveValues.match(/router\.refresh\(\)/g)?.length ?? 0;
  const stayOpenRefreshCount = saveValues.match(
    /resetForNextProduct\(\);\s*router\.refresh\(\)/g,
  )?.length ?? 0;

  expect(refreshCount).toBe(stayOpenRefreshCount);
});

test("save and create another continues from the product that was just created", () => {
  expect(productForm).toContain("sameTypeHref(result.data.createdProductId ?? result.data.id)");
  expect(productForm).toContain("groupAdding ? variantTemplateName ?? form.watch(\"name\")");
  expect(productsModal).toContain('key: `${modal}-${templateProduct?.id ?? "blank"}`');
  expect(productsModal).toContain('variantTemplateName: seedMode === "groupAdd" ? templateProduct?.name : undefined');
  const variantSave = productForm.slice(
    productForm.indexOf("if (values.variantGroupId || values.variantChildren.length > 0)"),
    productForm.indexOf("if (isEdit && productId)"),
  );
  expect(variantSave).not.toMatch(/resetForNextProduct\(\);\s*router\.refresh\(\)/);
});

test("save actions show loading only on the submitted action", () => {
  const formActions = productForm.slice(
    productForm.indexOf("function FormActions"),
    productForm.indexOf("function InfoTab"),
  );

  expect(productForm.match(/submitIntent={submitIntent}/g)?.length).toBe(2);
  expect(formActions).toContain('loading={loading && submitIntent === "sameType"}');
  expect(formActions).toContain('loading={loading && submitIntent === "save"}');
});

test("successful modal saves dismiss before navigation while create-another stays open", () => {
  expect(productModalFrame).toContain("const [dismissed, setDismissed] = useState(false);");
  expect(productModalFrame).toContain("if (dismissed) return null;");
  expect(productModalFrame).toContain("<ProductModalDismissContext.Provider value={dismiss}>");
  expect(productForm).toContain("const dismissProductModalAfterSave = useDismissProductModalAfterSave();");

  const variantSave = productForm.slice(
    productForm.indexOf("if (values.variantGroupId || values.variantChildren.length > 0)"),
    productForm.indexOf("if (isEdit && productId)"),
  );
  const variantDismiss = variantSave.indexOf("dismissProductModalAfterSave?.();");
  expect(variantSave.indexOf('if (!isEdit && submitIntent === "sameType")')).toBeLessThan(variantDismiss);
  const variantSaveNavigation = variantSave.indexOf("navigateAfterModal(", variantDismiss);
  expect(variantSaveNavigation).toBeGreaterThan(variantDismiss);

  const editSave = productForm.slice(
    productForm.indexOf("if (isEdit && productId)"),
    productForm.indexOf("const res = await createProduct(values)"),
  );
  const editDismiss = editSave.indexOf("dismissProductModalAfterSave?.();");
  expect(editDismiss).toBeGreaterThan(-1);
  expect(editDismiss).toBeLessThan(editSave.indexOf("navigateAfterModal(href)"));

  const createSave = productForm.slice(
    productForm.indexOf("const res = await createProduct(values)"),
    productForm.indexOf("function resetForNextProduct"),
  );
  const createAnother = createSave.indexOf('if (submitIntent === "sameType")');
  const createDismiss = createSave.indexOf("dismissProductModalAfterSave?.();");
  expect(createAnother).toBeGreaterThan(-1);
  expect(createAnother).toBeLessThan(createDismiss);
  expect(createSave.indexOf("resetForNextProduct();")).toBeLessThan(createDismiss);
  expect(createDismiss).toBeLessThan(createSave.indexOf("navigateAfterModal(createdProductHref"));
});

// Replay the navigation callback used by the form with a browser-history model.
function editorHistory(page) {
  const inventory = "/inventory?tab=products";
  const detail = "/products/example";
  const entries = [inventory, detail, `${detail}?edit=1`];
  let index = entries.length - 1;
  const router = {
    back() { index -= 1; },
    replace(href) { entries[index] = href; },
    push(href) { entries.splice(++index, entries.length, href); },
  };
  const navigation = page.match(/closeNavigation="(\w+)"/)[1];
  const callback = productForm.match(/const navigateAfterModal = \(href: string\) => \{([\s\S]*?)\n  \};/)[1];
  const navigate = new Function("router", "closeNavigation", "doneHref", "href", callback);
  return { inventory, detail, router, current: () => entries[index], save: (href = detail) => navigate(router, navigation, detail, href) };
}

test("saving from intercepted detail then closing once returns to inventory", () => {
  const history = editorHistory(interceptedDetailPage);
  history.save();
  expect(history.current()).toBe(history.detail);
  history.router.back();
  expect(history.current()).toBe(history.inventory);
});

test("repeated edit/save cycles do not accumulate detail history entries", () => {
  const history = editorHistory(interceptedDetailPage);
  history.save();
  history.router.push(`${history.detail}?edit=1`);
  history.save();
  history.router.back();
  expect(history.current()).toBe(history.inventory);
});

test("saving a product does not revalidate the whole app layout", () => {
  const updateProduct = productActions.slice(
    productActions.indexOf("export async function updateProduct("),
    productActions.indexOf("export async function createProduct(", productActions.indexOf("export async function updateProduct(")),
  );

  expect(updateProduct.match(/revalidateProductPage\(/g)?.length).toBe(5);
  expect(updateProduct).toContain("if (!options.deferInventoryRefresh) revalidateProductPage(Routes.Inventory);");

  const updateProductStock = productActions.slice(
    productActions.indexOf("export async function updateProductStock("),
    productActions.indexOf("/** Cập nhật SP", productActions.indexOf("export async function updateProductStock(")),
  );
  expect(updateProductStock.match(/revalidateProductPage\(/g)?.length).toBe(4);
  expect(productVariantActions.match(/revalidateAppDataPage\(/g)?.length).toBe(5);
  expect(productVariantActions).toContain("if (!options.deferInventoryRefresh) revalidateAppDataPage(Routes.Inventory);");
  expect(productVariantActions).not.toContain('revalidateAppData("/(app)", "layout")');
  expect(productForm).toContain("scheduleAppDataRefreshOnReturn(Routes.Inventory)");
  expect(appDataSyncProvider).toContain("startTransition(() => {");
  expect(appDataSyncProvider).toContain("router.refresh();");
  expect(appDataSyncProvider).toContain("shouldRefreshDeferredAppPath({");
  expect(deferredAppRouteRefresh).toContain("pendingPath === currentPath && !modalOpen");
});

test("save and create another still navigates to its new editor", () => {
  const history = editorHistory(interceptedDetailPage);
  const next = "/inventory?tab=products&productModal=sameType&sameTypeAs=example";
  history.save(next);
  expect(history.current()).toBe(next);
});

test("hard-loaded editor replaces its URL on save", () => {
  const history = editorHistory(detailPage);
  history.save();
  expect(history.current()).toBe(history.detail);
});
