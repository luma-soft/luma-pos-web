"use client";

import { useEffect, useState } from "react";
import { EditHistoryList, type EditHistoryEntry, type EditHistoryFieldFormatter } from "./edit-history-list";
import { loadDocumentEditHistory } from "./edit-history-actions";

/**
 * Loads and shows the edit history of a purchase or internal-use document.
 * `version` changes when the document is saved again, so the list reloads.
 */
export function DocumentEditHistory({
  kind,
  id,
  version,
  variant,
  formatField,
  className,
}: {
  kind: "purchase" | "internal_use";
  id: string;
  version: string;
  variant?: "desktop" | "mobile";
  formatField?: EditHistoryFieldFormatter;
  className?: string;
}) {
  const key = `${kind}:${id}:${version}`;
  const [state, setState] = useState<{ key: string; entries: EditHistoryEntry[] } | null>(null);

  useEffect(() => {
    let active = true;
    loadDocumentEditHistory(kind, id)
      .then((entries) => { if (active) setState({ key, entries }); })
      .catch(() => { if (active) setState({ key, entries: [] }); });
    return () => { active = false; };
  }, [kind, id, key]);

  const entries = state?.key === key ? state.entries : [];
  if (entries.length === 0) return null;
  return (
    <div className={className}>
      <EditHistoryList entries={entries} variant={variant} priceKind={kind === "purchase" ? "unitCost" : "costPrice"} formatField={formatField} />
    </div>
  );
}
