import { cache } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireStoreContext, UnauthorizedError } from "@/lib/auth/store-context";
import { resolveMediaLibraryItem } from "@/lib/media/library";
import { isPdfFile } from "@/components/media/pdf-viewer-utils";
import { Routes } from "@/lib/routes";
import { PdfReaderTab } from "./pdf-reader-tab";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

const loadItem = cache(async (encodedId: string) => {
  const context = await requireStoreContext().catch((error: unknown) => {
    if (error instanceof UnauthorizedError) redirect(Routes.Login);
    throw error;
  });
  const { storeId, userId, role, features } = context;
  // Deleted files and links to another store look the same: not found.
  const item = await resolveMediaLibraryItem({ storeId, userId, role, features }, decodeURIComponent(encodedId))
    .catch(() => null);
  return item?.kind === "document" && isPdfFile(item) ? item : null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = await loadItem((await params).id);
  return item ? { title: item.title } : {};
}

/** One library PDF filling a browser tab of its own, without the app's menu. */
export default async function LibraryPdfPage({ params }: Props) {
  const item = await loadItem((await params).id);
  if (!item) notFound();
  return <PdfReaderTab item={item} />;
}
