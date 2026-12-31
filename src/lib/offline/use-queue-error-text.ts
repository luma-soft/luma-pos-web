"use client";

import { useTranslations } from "next-intl";

/** Messages that need a reference or column the queue does not keep. */
const NEEDS_DETAILS = new Set(["errors.serverErrorWithReference", "errors.missingDatabaseColumn", "errors.schemaOutOfDate"]);

/** Why the server refused a queued sale or payment, in the user's language. */
export function useQueueErrorText() {
  const t = useTranslations();
  return (key: string | undefined) => key && !NEEDS_DETAILS.has(key) && t.has(key) ? t(key as never) : t("offline.issues.refused");
}
