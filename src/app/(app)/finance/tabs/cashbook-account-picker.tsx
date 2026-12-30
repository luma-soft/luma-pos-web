"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Select } from "@/components/ui/select";
import { Routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

export type CashbookAccountOption = { value: string; label: string; detail: string; hint: string };

/** Which account of the bank fund the cash book shows. With a single account there is nothing to choose. */
export function CashbookAccountPicker({ accounts, accountId, variant = "desktop" }: {
  accounts: CashbookAccountOption[];
  accountId: string;
  variant?: "desktop" | "mobile";
}) {
  const t = useTranslations("cashbook");
  const router = useRouter();
  const params = useSearchParams();
  const selected = accounts.find((account) => account.value === accountId);
  if (accounts.length < 2 && !selected) return null;

  function pick(account: string) {
    const next = new URLSearchParams(params.toString());
    next.set("tab", "cashbook");
    next.set("fund", "bank");
    if (account) next.set("account", account);
    else next.delete("account");
    next.delete("page");
    next.delete("expanded");
    router.push(`${Routes.Finance}?${next.toString()}`, { scroll: false });
  }

  const mobile = variant === "mobile";
  return (
    <Select
      aria-label={t("accounts")}
      title={selected?.hint}
      value={selected ? accountId : ""}
      onValueChange={pick}
      options={[{ value: "", label: t("allAccounts") }, ...accounts]}
      menuMinWidth={mobile ? undefined : 320}
      rootClassName={mobile ? "block w-full" : "max-w-full"}
      className={cn(
        mobile ? "h-12 rounded-[18px] border-0 pl-4 text-[15px]" : "min-w-52 lg:h-11",
        selected && (mobile ? "text-ios-accent" : "border-primary-600 ring-1 ring-primary-600"),
      )}
    />
  );
}
