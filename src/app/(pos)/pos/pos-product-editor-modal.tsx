import { ProductModalFrame } from "@/components/product-modal-frame";
import { LazyNewProductForm } from "@/app/(app)/products/new/lazy-product-form";
import { loadProductEditor, type SP } from "@/app/(app)/inventory/tabs/product-editor-data";

/** ProductEditorModal for /pos: same data, the form loads as its own chunk. */
export async function PosProductEditorModal(props: {
  searchParams: SP;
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
