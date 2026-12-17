import { ProductModalFrame } from "@/components/product-modal-frame";
import { NewProductForm } from "../../products/new/product-form";
import { loadProductEditor, type SP } from "./product-editor-data";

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
      <NewProductForm key={editor.key} {...editor.form} />
    </ProductModalFrame>
  );
}
