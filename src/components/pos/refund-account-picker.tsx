"use client";

import { useTranslations } from "next-intl";
import { Select } from "@/components/ui/select";
import { transferAccountOption, type TransferAccountOption } from "@/components/use-transfer-accounts";
import { cn } from "@/lib/utils";

/** The account a refund by transfer leaves from. With a single account there is nothing to choose. */
export function RefundAccountPicker({ accounts, accountId, onAccountChange, variant = "desktop" }: {
  accounts: TransferAccountOption[];
  accountId: string;
  onAccountChange: (accountId: string) => void;
  variant?: "desktop" | "mobile";
}) {
  const t = useTranslations("pos.transfer");
  if (accounts.length < 2) return null;
  const mobile = variant === "mobile";
  return (
    <div className={cn(mobile ? "space-y-2 rounded-[16px] bg-surface p-3.5" : "space-y-1")}>
      <span className={cn("block", mobile ? "text-[15px] text-ios-label-secondary" : "text-slate-500")}>{t("refundAccount")}</span>
      <Select
        aria-label={t("refundAccount")}
        value={accountId}
        onValueChange={onAccountChange}
        options={accounts.map(transferAccountOption)}
        size={mobile ? undefined : "sm"}
        rootClassName="w-full"
        className="w-full min-w-0"
      />
    </div>
  );
}
