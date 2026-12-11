"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";

/**
 * Opened in place of an edit form when the document can no longer be edited:
 * an edit opened from a page loaded before the document was cancelled,
 * edited into a replacement, merged or returned. The save would be refused
 * by the server anyway; this stops the user before they re-enter anything.
 *
 * Shows the shared alert dialog (mounted in the root layout, so it stays open
 * across navigation) and immediately returns to the page the user came from,
 * so no separate page is shown. Without in-app history, it falls back to the
 * document itself.
 */
export function EditBlockedNotice({
  code,
  documentHref,
  replacementHref,
  message,
}: {
  code: string;
  documentHref: string;
  replacementHref?: string | null;
  /** Specific reason; defaults to the generic stale/cancelled message. */
  message?: string;
}) {
  const t = useTranslations();
  const router = useRouter();
  const { alert, confirm } = useConfirmDialog();
  const shownRef = useRef(false);

  useEffect(() => {
    if (shownRef.current) return;
    shownRef.current = true;

    const options = {
      title: t("editBlocked.title", { code }),
      description: message ?? t("editBlocked.message"),
      variant: "warning" as const,
    };
    const result = replacementHref
      ? confirm({ ...options, confirmLabel: t("editBlocked.openReplacement"), cancelLabel: t("common.close") })
      : alert(options).then(() => false);

    if (window.history.length > 1) router.back();
    else router.replace(documentHref);

    void result.then((openReplacement) => {
      if (openReplacement && replacementHref) router.push(replacementHref);
    });
  }, [alert, confirm, code, documentHref, message, replacementHref, router, t]);

  return null;
}
