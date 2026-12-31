"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { PARTNERS_PAGE_CLASS, PartnersHeader } from "@/app/(app)/partners/partners-header";
import { ListSearchFilterBar, ListSearchInput } from "@/components/list-search-filter";
import { MobileBottomSearchBar } from "@/components/mobile-bottom-bar";
import { cn, formatCurrency } from "@/lib/utils";
import { OfflineFilterMenu } from "./offline-parts";

export type OwingFilter = "all" | "owing";

/** Customers / Suppliers list: the online header, totals row and search bar docked at the bottom. */
export function PartnerListScreen({ tab, query, onQuery, searchPlaceholder, owing, onOwing, createLabel, onNeedsConnection, totals, empty, children }: {
  tab: "customers" | "suppliers";
  query: string;
  onQuery: (query: string) => void;
  searchPlaceholder: string;
  owing: OwingFilter;
  onOwing: (owing: OwingFilter) => void;
  createLabel: string;
  onNeedsConnection: () => void;
  totals: ReactNode;
  empty: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations();
  const searchBar = (
    <ListSearchFilterBar
      search={<ListSearchInput value={query} onChange={(event) => onQuery(event.target.value)} placeholder={searchPlaceholder} autoComplete="off" />}
      filter={(
        <OfflineFilterMenu<OwingFilter>
          label={t("suppliers.filter.debtStatus")}
          value={owing}
          onChange={onOwing}
          options={[{ value: "all", label: t("mobile.suppliers.all") }, { value: "owing", label: t("mobile.suppliers.owing") }]}
        />
      )}
      mobileAction={{ label: createLabel, onClick: onNeedsConnection }}
    />
  );
  return (
    <div className={PARTNERS_PAGE_CLASS}>
      <PartnersHeader tab={tab} />
      {totals}
      <div className="mb-4 flex max-lg:hidden">{searchBar}</div>
      {empty || (
        // Inset separators like the online lists (they start after the icon).
        <div className="-mx-4 bg-surface pt-2 sm:-mx-6 lg:mx-0 [&>*]:bg-[linear-gradient(var(--color-border),var(--color-border))] [&>*]:bg-[length:calc(100%-70px)_1px] [&>*]:bg-right-bottom [&>*]:bg-no-repeat">
          {children}
        </div>
      )}
      <MobileBottomSearchBar>{searchBar}</MobileBottomSearchBar>
    </div>
  );
}

/** Amount row of a partner profile. */
export function MoneyRow({ label, value, valueClassName }: { label: string; value: number; valueClassName?: string }) {
  return (
    <div className="flex min-h-11 items-center gap-3 px-4 py-[11px] text-[17px]">
      <span className="min-w-0 flex-1">{label}</span>
      <span className={cn("text-[15px] tabular-nums", valueClassName)}>{formatCurrency(value)}</span>
    </div>
  );
}
