import { ProductModalFrame } from "@/components/product-modal-frame";
import { LazyNewProductForm } from "../../products/new/lazy-product-form";
import { loadProductEditor, type SP } from "./product-editor-data";

/**
 * The product form opens on demand (?modal=…), so it loads as its own chunk:
 * its code and schemas (zod) stay out of the inventory, product and POS
 * screens' first load.
 */
export async function ProductEditorModal(props: {
  searchParams: SP;
  closeHrefOverride?: string;
  closeNavigation?: "back" | "push" | "replace";
  cancelNavigation?: "back" | "push" | "replace";
}) {
  const editor = await loadProductEditor(props);
  if (!editor) return null;
  return (
    <ProductModalFrame {...editor.frame}>
      <LazyNewProductForm key={editor.key} {...editor.form} />
    </ProductModalFrame>
  );
}
