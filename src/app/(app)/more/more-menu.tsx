import type { ReactNode } from "react";
import {
  BarChart3,
  BellDot,
  BookOpen,
  Building2,
  Camera,
  Clock3,
  Cpu,
  FileText,
  Images,
  Lightbulb,
  Settings,
  Sparkles,
  Truck,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { MobileListRow, MobileListSection } from "@/components/mobile-ui";
import { MobileMoreQuickSearch, type MobileMoreSearchEntry } from "@/components/mobile-more-quick-search";
import { SHIFT_MANAGEMENT_UI_ENABLED } from "@/lib/features";
import { Routes } from "@/lib/routes";

/** Which More destinations a user has; decided by the page (or the copy saved for offline use). */
export type MoreAccess = {
  manager: boolean;
  stock: boolean;
  sales: boolean;
  serviceJobs: boolean;
  cameraQuote: boolean;
  hunonicPriceList: boolean;
  rangDongPriceList: boolean;
  ai: boolean;
};

/** The More list with its search, shared by the page and the offline shell; `children` closes it (account section). */
export function MoreMenu({ access, isAvailable = () => true, children }: {
  access: MoreAccess;
  /** The offline shell dims destinations that need a connection. */
  isAvailable?: (href: string) => boolean;
  children?: ReactNode;
}) {
  const t = useTranslations();
  const { manager, stock, sales, serviceJobs, cameraQuote, hunonicPriceList, rangDongPriceList, ai } = access;
  const row = (href: string, icon: LucideIcon, title: string, subtitle?: string) => (
    <MobileListRow
      key={href}
      href={href}
      icon={icon}
      title={title}
      subtitle={subtitle}
      target={subtitle ? "_blank" : undefined}
      dimmed={!isAvailable(href)}
    />
  );
  const searchEntries: MobileMoreSearchEntry[] = [
    { href: Routes.Notifications, label: t("nav.notifications"), subtitle: t("mobile.more.notificationsHint") },
    ...(manager ? [{ href: Routes.Reports, label: t("nav.reports"), subtitle: t("mobile.more.reportsHint") }] : []),
    ...(sales ? [
      { href: `${Routes.Partners}?tab=customers`, label: t("nav.customers"), subtitle: t("mobile.more.customersHint") },
      { href: Routes.Projects, label: t("nav.projects"), subtitle: t("mobile.more.projectsHint") },
    ] : []),
    ...(stock ? [
      { href: `${Routes.Partners}?tab=suppliers`, label: t("nav.suppliers"), subtitle: t("mobile.more.suppliersHint") },
      { href: `${Routes.Inventory}?tab=products`, label: t("nav.products"), subtitle: t("mobile.more.productsHint") },
      { href: `${Routes.Inventory}?tab=purchases`, label: t("nav.purchases"), subtitle: t("mobile.more.purchasesHint") },
      { href: `${Routes.Inventory}?tab=stock`, label: t("nav.stocktakes"), subtitle: t("mobile.more.stocktakesHint") },
    ] : []),
    { href: Routes.Library, label: t("nav.library"), subtitle: t("mobile.more.libraryHint") },
    ...(sales && cameraQuote ? [{ href: Routes.CameraQuote, label: t("mobile.more.cameraQuote"), subtitle: t("mobile.more.cameraQuoteHint"), external: true }] : []),
    ...(sales && hunonicPriceList ? [{ href: Routes.HunonicPriceList, label: t("mobile.more.hunonicPriceList"), subtitle: t("mobile.more.hunonicPriceListHint"), external: true }] : []),
    ...(sales && rangDongPriceList ? [{ href: Routes.RangDongSmartPriceList, label: t("mobile.more.rangDongPriceList"), subtitle: t("mobile.more.rangDongPriceListHint"), external: true }] : []),
    ...(manager ? [
      { href: Routes.Finance, label: t("nav.groups.finance"), subtitle: t("mobile.more.financeHint") },
      { href: Routes.Accounting, label: t("nav.accounting") },
      { href: Routes.TaxDeclarations, label: t("nav.taxDeclarations") },
    ] : []),
    ...(serviceJobs ? [{ href: Routes.ServiceJobs, label: t("mobile.more.serviceJobs") }] : []),
    ...(sales ? [{ href: `${Routes.Sales}?tab=returns`, label: t("nav.returns"), subtitle: t("mobile.more.returnsHint") }] : []),
    ...(sales && SHIFT_MANAGEMENT_UI_ENABLED ? [{ href: `${Routes.Finance}?tab=shifts`, label: t("nav.shifts"), subtitle: t("mobile.more.shiftHint") }] : []),
    ...(ai ? [{ href: "/ai", label: t("nav.ai"), subtitle: t("mobile.more.aiHint") }] : []),
    { href: Routes.Tools, label: t("nav.tools"), subtitle: t("mobile.more.toolsHint") },
    ...(manager ? [
      { href: Routes.Settings, label: t("nav.settings"), subtitle: t("mobile.more.settingsHint") },
      { href: Routes.PrintSettings, label: t("mobile.more.printTemplates"), subtitle: t("mobile.more.printTemplatesHint") },
    ] : []),
    ...(sales ? [{ href: Routes.POS, label: t("nav.pos"), subtitle: t("mobile.more.posHint") }] : []),
  ];

  // Section order and grouping mirror MoreView.swift. Inventory, POS and returns
  // live in their own tabs on iOS, so they are only reachable through search here.
  return (
    <MobileMoreQuickSearch
      entries={searchEntries}
      searchLabel={t("mobile.more.searchPrompt")}
      emptyLabel={t("mobile.more.noResultsTitle")}
      clearLabel={t("common.clear")}
    >
      {(sales || stock) && (
        <MobileListSection title={t("nav.groups.partners")}>
          {sales && row(`${Routes.Partners}?tab=customers`, Users, t("nav.customers"))}
          {stock && row(`${Routes.Partners}?tab=suppliers`, Truck, t("nav.suppliers"))}
        </MobileListSection>
      )}

      <MobileListSection>
        {row(Routes.Notifications, BellDot, t("nav.notifications"))}
        {manager && row(Routes.Reports, BarChart3, t("nav.reports"))}
        {manager && row(`${Routes.Finance}?tab=summary`, Wallet, t("nav.groups.finance"))}
        {manager && row(Routes.Accounting, BookOpen, t("nav.accounting"))}
        {manager && row(Routes.TaxDeclarations, FileText, t("nav.taxDeclarations"))}
      </MobileListSection>

      {(sales || serviceJobs) && (
        <MobileListSection>
          {serviceJobs && row(Routes.ServiceJobs, Wrench, t("mobile.more.serviceJobs"))}
          {sales && row(Routes.Projects, Building2, t("nav.projects"))}
        </MobileListSection>
      )}

      <MobileListSection title={t("nav.tools")}>
        {row(Routes.Tools, Wrench, t("nav.tools"))}
        {sales && cameraQuote && row(Routes.CameraQuote, Camera, t("mobile.more.cameraQuote"), t("mobile.more.cameraQuoteHint"))}
        {sales && hunonicPriceList && row(Routes.HunonicPriceList, Cpu, t("mobile.more.hunonicPriceList"), t("mobile.more.hunonicPriceListHint"))}
        {sales && rangDongPriceList && row(Routes.RangDongSmartPriceList, Lightbulb, t("mobile.more.rangDongPriceList"), t("mobile.more.rangDongPriceListHint"))}
      </MobileListSection>

      {ai && (
        <MobileListSection title="AI">
          {row("/ai", Sparkles, t("nav.ai"))}
        </MobileListSection>
      )}

      <MobileListSection title={t("nav.groups.system")}>
        {row(Routes.Library, Images, t("nav.library"))}
      </MobileListSection>

      {sales && SHIFT_MANAGEMENT_UI_ENABLED && (
        <MobileListSection title={t("nav.shifts")}>
          {row(`${Routes.Finance}?tab=shifts`, Clock3, t("nav.shifts"))}
        </MobileListSection>
      )}

      {children}
    </MobileMoreQuickSearch>
  );
}

/** Settings row of the account section. */
export function MoreSettingsRow({ dimmed = false }: { dimmed?: boolean }) {
  const t = useTranslations();
  return <MobileListRow href={Routes.Settings} icon={Settings} title={t("nav.settings")} dimmed={dimmed} />;
}
