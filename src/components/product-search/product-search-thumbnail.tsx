"use client";

import { productDisplayName } from "@/lib/products/variant-presentation";

import { useState, useRef } from "react";
import { createPortal } from "react-dom";
import { categoryEmoji } from "@/lib/category-emoji";
import { useModalLayer } from "@/components/ui/use-modal-layer";

type ProductThumbnailLike = {
  name: string;
  categoryName?: string | null;
  imageUrls?: string[] | null;
};

export function ProductSearchThumbnail({ product }: { product: ProductThumbnailLike }) {
  const imageUrl = Array.isArray(product.imageUrls) && typeof product.imageUrls[0] === "string"
    ? product.imageUrls[0].trim()
    : "";
  const [imageFailed, setImageFailed] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  useModalLayer({ open: previewOpen && Boolean(imageUrl), onEscape: () => setPreviewOpen(false), elementRef: previewRef });

  return (
    <>
      {imageUrl && !imageFailed ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            setPreviewOpen(true);
          }}
          className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-md bg-surface-2 text-lg transition-opacity hover:opacity-80"
          aria-label={`Xem ảnh ${productDisplayName(product)}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt={productDisplayName(product)} loading="lazy" decoding="async" className="h-full w-full object-cover" onError={() => setImageFailed(true)} />
        </button>
      ) : (
        <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-md bg-surface-2 text-lg">
          {categoryEmoji(product.categoryName ?? null)}
        </div>
      )}
      {previewOpen && imageUrl && typeof document !== "undefined" && createPortal(
        <div ref={previewRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Ảnh ${productDisplayName(product)}`}
          className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/70 p-6"
          onClick={(event) => {
            event.stopPropagation();
            setPreviewOpen(false);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt={productDisplayName(product)} className="max-h-full max-w-full rounded-xl object-contain shadow-e2" onClick={(event) => event.stopPropagation()} />
        </div>,
        document.body,
      )}
    </>
  );
}
