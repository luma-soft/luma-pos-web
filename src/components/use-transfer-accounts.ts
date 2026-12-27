"use client";

import { useEffect, useState } from "react";

export type TransferAccountOption = { id: string; bankCode: string; accountNumber: string; accountName: string; isDefault: boolean };

/** Option for a bank account picker, the same wording everywhere. */
export function transferAccountOption(account: Pick<TransferAccountOption, "id" | "bankCode" | "accountNumber" | "accountName">) {
  return { value: account.id, label: `${account.bankCode} · ${account.accountNumber}`, description: account.accountName };
}

/**
 * The store's enabled bank accounts, loaded once `enabled`. Null while loading
 * or when they cannot be loaded, e.g. offline.
 */
export function useTransferAccounts(enabled: boolean) {
  const [accounts, setAccounts] = useState<TransferAccountOption[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled || accounts) return;
    let active = true;
    fetch("/api/mobile/payments/methods", { cache: "no-store" })
      .then((response) => response.json())
      .then((result: { ok: boolean; data?: { bankAccounts?: TransferAccountOption[] } }) => {
        if (!active) return;
        if (!result.ok || !result.data?.bankAccounts) throw new Error();
        setAccounts(result.data.bankAccounts);
        setFailed(false);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [accounts, enabled]);
  return { accounts, failed };
}
