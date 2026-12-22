"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MobileDetailNav } from "@/components/mobile-detail-nav";
import { Button } from "@/components/ui/button";

/** Body of the order dialog when the order does not exist or failed to load. */
export function OrderDetailUnavailable({ failed }: { failed: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex h-full flex-col">
      <MobileDetailNav title={t("orders.detail.unavailable")} />
      <div role="alert" className="grid flex-1 place-content-center justify-items-center gap-4 p-6 text-center">
        <p className="text-sm text-slate-500">{t(failed ? "orders.detail.loadFailed" : "orders.detail.notFound")}</p>
        {failed && (
          <Button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
            {t("common.retry")}
          </Button>
        )}
      </div>
    </div>
  );
}
