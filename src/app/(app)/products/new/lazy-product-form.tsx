"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

/**
 * NewProductForm in its own chunk, for screens where the form only opens on
 * demand (POS "Thêm hàng hóa"): its code (form, attributes, media upload,
 * schemas) is no longer part of the screen's first load.
 */
export const LazyNewProductForm = dynamic(
  () => import("./product-form").then((module) => module.NewProductForm),
  {
    loading: () => (
      <div className="grid min-h-60 place-items-center text-ios-label-secondary" role="status" aria-busy="true">
        <Loader2 className="size-6 animate-spin" aria-hidden="true" />
      </div>
    ),
  },
);

