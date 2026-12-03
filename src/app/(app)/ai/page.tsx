import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { getRole, requireUser } from "@/lib/actions/common";
import { getStoreSettings } from "@/lib/data/settings";
import { Text } from "@/components/ui/text";
import { Assistant } from "./assistant";
import { AiHelpButton } from "./ai-help-button";
import { AiMobileNav } from "./ai-mobile-nav";
import { requireStoreContext } from "@/lib/auth/store-context";
import { requirePageFeature } from "@/lib/tenancy/page-feature";

export const dynamic = "force-dynamic";

export default async function AiPage() {
  await requirePageFeature("ai_assistant");
  const context = await requireStoreContext();
  const [t, user, store] = await Promise.all([
    getTranslations(),
    requireUser(),
    getStoreSettings(context.storeId),
  ]);
  if (!store.prefs.ai.openaiApiKeySet) {
    const role = await getRole(user.id);
    redirect(role === "owner" ? "/settings?tab=ai" : "/dashboard");
  }

  return (
    <div className="flex h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] min-h-0 flex-col overflow-hidden p-4 [&_button]:min-h-11 [&_button]:min-w-11 max-lg:h-dvh max-lg:bg-canvas max-lg:p-0 sm:p-6 max-lg:sm:p-0 lg:h-dvh lg:[&_button]:min-h-0 lg:[&_button]:min-w-0">
      <AiMobileNav />
      <div className="sticky top-0 z-20 -mx-4 sm:-mx-6 -mt-4 sm:-mt-6 mb-5 shrink-0 bg-surface border-b border-border max-lg:hidden">
        <div className="min-h-13 px-4 sm:px-6 pt-2.5 flex items-center gap-2">
          <Text as="h1" weight="bold" className="text-[17px]" text={t("nav.ai")} />
          <AiHelpButton />
        </div>
      </div>

      <Assistant />
    </div>
  );
}
