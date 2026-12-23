"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { prepareTaxDeclaration, updateTaxDeclarationStatus } from "@/lib/actions/accounting";
import type { TaxDeclarationState } from "@/lib/data/tax-declarations";
import { settleAction } from "@/lib/settle-action";

type Props = {
  periodKey: string;
  declarationId: string | null;
  status: string | null;
  state: TaxDeclarationState;
  canPrepare: boolean;
  outdated: boolean;
};

/** Moves a return along: prepare, mark as filed, then record the tax office's answer. */
export function DeclarationActions({ periodKey, declarationId, status, state, canPrepare, outdated }: Props) {
  const t = useTranslations("taxDeclarations");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const run = (action: () => Promise<{ ok: true } | { ok: false; error: string }>) => startTransition(async () => {
    const result = await settleAction(action());
    setError(result.ok ? "" : result.error.startsWith("errors.") ? t("actionFailed") : result.error);
    if (result.ok) router.refresh();
  });
  const setStatus = (next: "submitted" | "accepted" | "rejected") => declarationId && run(() => updateTaxDeclarationStatus(declarationId, next, next === "submitted" ? reference : undefined));
  const message = error && <p role="alert" className="font-medium text-er">{error}</p>;

  if (state === "to_prepare" || state === "rejected") {
    return <div className="space-y-2">{message}<Button className="w-full" loading={pending} disabled={!canPrepare} onClick={() => run(() => prepareTaxDeclaration({ periodKey }))}>{t(state === "rejected" ? "actions.prepareAgain" : "actions.prepare")}</Button></div>;
  }
  if (state === "ready") {
    return (
      <div className="space-y-2">
        {message}
        {outdated && <Button className="w-full" variant="outline" loading={pending} disabled={!canPrepare} onClick={() => run(() => prepareTaxDeclaration({ periodKey }))}>{t("actions.refresh")}</Button>}
        <label className="block space-y-1"><span className="font-medium">{t("reference")}</span><Input value={reference} maxLength={120} onChange={(event) => setReference(event.target.value)} placeholder={t("referenceHint")} /></label>
        <Button className="w-full" loading={pending} onClick={() => setStatus("submitted")}>{t("actions.markFiled")}</Button>
      </div>
    );
  }
  if (state === "filed") {
    return (
      <div className="space-y-2">
        {message}
        {status === "submitted" && (
          <div className="flex gap-2">
            <Button className="flex-1" loading={pending} onClick={() => setStatus("accepted")}>{t("actions.accepted")}</Button>
            <Button className="flex-1" variant="outline" disabled={pending} onClick={() => setStatus("rejected")}>{t("actions.rejected")}</Button>
          </div>
        )}
        {outdated && <Button className="w-full" variant="outline" loading={pending} disabled={!canPrepare} onClick={() => run(() => prepareTaxDeclaration({ periodKey, amend: true }))}>{t("actions.amend")}</Button>}
      </div>
    );
  }
  return null;
}
