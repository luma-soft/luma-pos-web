import { getTranslations } from "next-intl/server";
import { getRole, requireUser } from "@/lib/actions/common";
import { getStoreSettings } from "@/lib/data/settings";
import { MobileListSection, MobileTopBar } from "@/components/mobile-ui";
import { ModeSwitcher } from "@/components/mode-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { LanguageSwitcher } from "@/components/language-switcher";
import { MobileLogoutRow } from "@/components/logout-button";
import { getMode, getTheme } from "@/lib/theme/cookie";
import { requireStoreContext } from "@/lib/auth/store-context";
import { MoreMenu, MoreSettingsRow } from "./more-menu";

export const dynamic = "force-dynamic";

export default async function MorePage() {
  const user = await requireUser();
  const context = await requireStoreContext();
  const [role, store, t, mode, theme] = await Promise.all([
    getRole(user.id),
    getStoreSettings(context.storeId),
    getTranslations(),
    getMode(),
    getTheme(),
  ]);
  const manager = role === "owner" || role === "manager";
  const sales = manager || role === "cashier";

  return (
    <div className="min-h-full bg-canvas lg:p-6">
      <MobileTopBar title={t("nav.more")} />

      <div className="mx-auto max-w-2xl px-ios-inset pb-6 lg:rounded-card lg:border lg:border-border lg:bg-surface lg:p-6">
        <MoreMenu
          access={{
            manager,
            stock: manager || role === "warehouse",
            sales,
            serviceJobs: sales && context.features.field_services,
            cameraQuote: context.features.camera_quote_builder,
            hunonicPriceList: context.features.hunonic_price_list,
            rangDongPriceList: context.features.rang_dong_price_list,
            ai: context.features.ai_assistant && store.prefs.ai.openaiApiKeySet,
          }}
        >
          {/* iOS keeps appearance in Settings; staff without Settings access keep it here. */}
          {!manager && <MobileListSection title={t("mobile.more.preferences")}>
            <div className="space-y-2 p-4">
              <ModeSwitcher current={mode} />
              <ThemeSwitcher current={theme} />
              <LanguageSwitcher />
            </div>
          </MobileListSection>}

          <MobileListSection title={t("mobile.more.account")}>
            {manager && <MoreSettingsRow />}
            <MobileLogoutRow userId={user.id} />
          </MobileListSection>
        </MoreMenu>
      </div>
    </div>
  );
}
