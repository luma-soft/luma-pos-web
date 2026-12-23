"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FileCode2 } from "lucide-react";
import { SearchableSelect, type ComboOption } from "@/components/combobox";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import type { DeclarationXmlProblem } from "@/lib/accounting/declaration-xml";
import { updateTaxWard } from "@/lib/actions/accounting";
import { settleAction } from "@/lib/settle-action";
import { cn } from "@/lib/utils";
import { findWardOptions } from "./ward-actions";

/** The file for the tax portal, and the ward that tells which tax office it goes to. */
export function DeclarationXmlPanel({ href, ward, problem }: { href: string; ward: ComboOption | null; problem: DeclarationXmlProblem | null }) {
  const t = useTranslations("taxDeclarations");
  const router = useRouter();
  const [found, setFound] = useState<ComboOption[]>([]);
  const [chosen, setChosen] = useState(ward);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const latest = useRef(0);

  async function search(query: string) {
    const request = ++latest.current;
    setSearching(true);
    const options = await findWardOptions(query).catch(() => []);
    if (request !== latest.current) return;
    setFound(options);
    setSearching(false);
  }

  function choose(code: string) {
    const next = found.find((option) => option.value === code);
    if (!next || code === chosen?.value) return;
    const previous = chosen;
    setChosen(next);
    startTransition(async () => {
      const result = await settleAction(updateTaxWard(code));
      setFailed(!result.ok);
      if (result.ok) router.refresh();
      else setChosen(previous);
    });
  }

  const options = chosen && !found.some((option) => option.value === chosen.value) ? [chosen, ...found] : found;
  return (
    <div className="space-y-2 border-t border-border pt-3">
      <div className="space-y-1">
        <span className="font-medium">{t("xml.ward")}</span>
        <SearchableSelect value={chosen?.value ?? ""} onChange={choose} options={options} onSearchChange={search} loading={searching} showSearch allowClear={false} disabled={pending} placeholder={t("xml.wardPlaceholder")} ariaLabel={t("xml.ward")} />
        {chosen?.description && <p className="text-xs text-slate-500">{chosen.description}</p>}
      </div>
      {failed && <p role="alert" className="font-medium text-er">{t("actionFailed")}</p>}
      {problem || pending
        ? <Button className="w-full" variant="outline" disabled><FileCode2 aria-hidden="true" />{t("xml.download")}</Button>
        : <a href={href} download className={cn(buttonVariants({ variant: "outline" }), "w-full")}><FileCode2 aria-hidden="true" />{t("xml.download")}</a>}
      <p className="text-xs text-slate-500">{t(problem ? `xml.problem.${problem}` : "xml.hint")}</p>
    </div>
  );
}
