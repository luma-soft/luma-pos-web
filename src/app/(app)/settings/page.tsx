import { SettingsClient } from "./settings-client";
import { getStoreSettings } from "@/lib/data/settings";
import { getCameraQuoteFormOptions } from "@/lib/data/camera-quotes";
import { requireUser, getRole } from "@/lib/actions/common";
import { resolveNotificationChannels } from "@/lib/notifications/channels";
import { requireStoreContext } from "@/lib/auth/store-context";
import { canViewPurchasePrices } from "@/lib/pricing/system-price-books";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const context = await requireStoreContext();
  const storePromise = getStoreSettings(context.storeId);
  const cameraQuoteOptionsPromise = getCameraQuoteFormOptions(context.storeId, false, false);
  const params = await searchParams;
  let canManage = false;
  let canEditAi = false;
  try {
    const role = await getRole((await requireUser()).id);
    canManage = role === "owner" || role === "manager";
    canEditAi = role === "owner";
  } catch { /* layout handles auth */ }
  const store = await storePromise;
  const cameraQuoteOptions = await cameraQuoteOptionsPromise;
  return (
    <SettingsClient
      store={store}
      canManage={canManage}
      canEditAi={canEditAi}
      canViewPurchasePrices={canViewPurchasePrices(context.role)}
      userId={context.userId}
      notificationChannels={resolveNotificationChannels()}
      cameraQuoteOptions={cameraQuoteOptions}
      initialTab={params.tab}
    />
  );
}
