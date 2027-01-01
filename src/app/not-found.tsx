import { SearchX } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { HistoryBackLink } from "@/components/history-back-link";
import { buttonVariants } from "@/components/ui/button-variants";
import { Routes } from "@/lib/routes";

/** Always offers a way back: the Home Screen app has no browser buttons. */
export default async function NotFound() {
  const t = await getTranslations();
  return (
    <main className="grid min-h-[78vh] place-items-center p-6 text-center">
      <div className="w-full max-w-md">
        <SearchX className="mx-auto size-12 text-slate-400" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-bold">{t("appError.notFoundTitle")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">{t("appError.notFoundDescription")}</p>
        <HistoryBackLink fallbackHref={Routes.Dashboard} className={`${buttonVariants()} mt-6`}>{t("common.back")}</HistoryBackLink>
      </div>
    </main>
  );
}
