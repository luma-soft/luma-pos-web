"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Copy, EyeOff, Loader2, Plus, Save, Star } from "lucide-react";
import {
  deactivateLabelTemplate,
  duplicateLabelTemplate,
  saveLabelTemplate,
  setDefaultLabelTemplate,
} from "@/lib/actions/label-templates";
import { BUILT_IN_LABEL_TEMPLATES, DEFAULT_LABEL_TEMPLATE, type LabelTemplate } from "@/lib/labels/template-shared";
import { Routes } from "@/lib/routes";
import { MobileDetailHeader } from "@/components/mobile-detail-header";
import { cn } from "@/lib/utils";
import { NumberInput } from "@/components/ui/number-input";
import { MobileDetailNav } from "@/components/mobile-detail-nav";
import { MenuAction } from "@/app/(app)/partners/tabs/customer-mobile";
import {
  TEMPLATE_INPUT,
  TemplateField as Field,
  TemplateListPhone,
  TemplateOptionList,
  TemplateOptionRow,
  TemplatePanel as Panel,
  TemplateStatus,
} from "../template-settings-ui";

const TOGGLES = ["showName", "showSku", "showPrice", "showUnit", "showBarcodeText", "showStoreName"] as const;

export function LabelSettingsForm({ templates }: { templates: LabelTemplate[] }) {
  const t = useTranslations();
  const router = useRouter();
  const [drafts, setDrafts] = useState<LabelTemplate[]>(templates);
  const [selectedId, setSelectedId] = useState(() => templates[0]?.id ?? DEFAULT_LABEL_TEMPLATE.id);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const selected = drafts.find((template) => template.id === selectedId) ?? drafts[0] ?? DEFAULT_LABEL_TEMPLATE;
  const persisted = !selected.id.startsWith("draft-") && !selected.id.startsWith("default-");
  const activeTemplates = useMemo(() => drafts.filter((template) => template.isActive), [drafts]);

  function patch(value: Partial<LabelTemplate>) {
    setDrafts((current) => current.map((item) => item.id === selected.id ? { ...item, ...value } : item));
  }

  function addTemplate() {
    const id = `draft-label-${Date.now()}`;
    const next: LabelTemplate = {
      ...DEFAULT_LABEL_TEMPLATE,
      id,
      name: t("labelSettings.newTemplateName"),
      isDefault: activeTemplates.length === 0,
      sortOrder: drafts.length * 10,
    };
    setDrafts((current) => [next, ...current]);
    setSelectedId(id);
    setMsg(null);
  }

  function runAction(
    action: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>,
    successKey: string,
    onSuccess?: (data: unknown) => void,
  ) {
    startTransition(async () => {
      setMsg(null);
      const result = await action();
      if (result.ok) {
        onSuccess?.(result.data);
        setMsg({ ok: true, text: t(successKey as never) });
        router.refresh();
      } else {
        setMsg({ ok: false, text: t(result.error as never) });
      }
    });
  }

  function save() {
    const oldId = selected.id;
    runAction(
      () => saveLabelTemplate({
        id: persisted ? selected.id : undefined,
        name: selected.name,
        widthMm: selected.widthMm,
        heightMm: selected.heightMm,
        columns: selected.columns,
        gapMm: selected.gapMm,
        barcodeType: selected.barcodeType,
        showName: selected.showName,
        showSku: selected.showSku,
        showPrice: selected.showPrice,
        showUnit: selected.showUnit,
        showBarcodeText: selected.showBarcodeText,
        showStoreName: selected.showStoreName,
        barcodeHeightMm: selected.barcodeHeightMm,
        barcodeQuietMm: selected.barcodeQuietMm,
        fontScale: selected.fontScale,
        isDefault: selected.isDefault,
        isActive: selected.isActive,
        sortOrder: selected.sortOrder,
      }),
      "labelSettings.saved",
      (data) => {
        const nextId = (data as { id?: string } | undefined)?.id;
        if (!nextId || nextId === oldId) return;
        setDrafts((current) => current.map((item) => item.id === oldId ? { ...item, id: nextId } : item));
        setSelectedId(nextId);
      },
    );
  }

  const inputCls = TEMPLATE_INPUT;

  const duplicate = () => persisted && runAction(() => duplicateLabelTemplate(selected.id), "labelSettings.duplicated");
  const makeDefault = () => persisted && runAction(() => setDefaultLabelTemplate(selected.id), "labelSettings.defaultSaved");
  const deactivate = () => persisted && runAction(() => deactivateLabelTemplate(selected.id), "labelSettings.deactivated");

  return (
    <>
    {/* Phones: iOS navigation bar with the template actions in its "…" menu. */}
    <MobileDetailNav
      title={t("labelSettings.title")}
      actions={(
        <>
          <MenuAction icon={Save} label={t("labelSettings.saveTemplate")} onSelect={save} disabled={pending} />
          <MenuAction icon={Plus} label={t("labelSettings.createTemplate")} onSelect={addTemplate} disabled={pending} />
          <MenuAction icon={Copy} label={t("labelSettings.duplicate")} onSelect={duplicate} disabled={!persisted || pending} />
          <MenuAction icon={Star} label={t("labelSettings.setDefault")} onSelect={makeDefault} disabled={!persisted || selected.isDefault || pending} />
          <MenuAction icon={EyeOff} label={t("labelSettings.deactivate")} onSelect={deactivate} disabled={!persisted || selected.isDefault || pending} destructive />
        </>
      )}
    />
    <div className="px-3 py-3 pb-[calc(env(safe-area-inset-bottom)+3rem)] md:p-6 max-lg:px-ios-inset max-lg:pt-2">
      <MobileDetailHeader
        backHref={Routes.Settings}
        returnToPrevious
        backLabel={t("common.back")}
        title={t("labelSettings.title")}
        subtitle={t("labelSettings.settingsDesc")}
        flush
        className="-mx-3 -mt-3 mb-5 md:-mx-6 md:-mt-6 max-lg:hidden"
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[320px_minmax(0,1fr)] max-lg:gap-ios-section">
        <TemplateListPhone
          title={t("labelSettings.templateCount", { count: drafts.length })}
          templates={drafts}
          selectedId={selected.id}
          onSelect={(id) => { setSelectedId(id); setMsg(null); }}
          emptyLabel={t("labelSettings.templateList")}
          subtitle={(item) => `${item.widthMm}x${item.heightMm}mm · ${item.columns} ${t("labelSettings.columnsShort")} · ${item.isActive ? t("labelSettings.active") : t("labelSettings.inactive")}`}
        />
        <aside className="rounded-card border border-border bg-surface max-lg:hidden">
          <div className="flex items-center justify-between border-b border-border-soft p-3">
            <div className="text-sm font-bold">{t("labelSettings.templateList")}</div>
            <button type="button" onClick={addTemplate} aria-label={t("common.add")} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary-600 px-3 text-xs font-semibold text-white min-w-11">
              <Plus className="h-3.5 w-3.5" />
              {t("common.add")}
            </button>
          </div>
          <div className="max-h-[620px] overflow-y-auto p-2">
            {drafts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => { setSelectedId(item.id); setMsg(null); }}
                aria-pressed={selected.id === item.id}
                className={cn(
                  "mb-1 min-h-11 w-full rounded-lg border px-3 py-2.5 text-left text-sm transition",
                  selected.id === item.id ? "border-primary-500 bg-primary-50 text-primary-800 dark:bg-primary-950/40 dark:text-primary-200" : "border-transparent hover:bg-surface-2",
                  !item.isActive && "opacity-60",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate font-semibold">{item.name}</span>
                  {item.isDefault && <Star className="h-3.5 w-3.5 shrink-0 fill-current text-primary-600" />}
                </span>
                <span className="mt-1 block text-xs text-slate-500">
                  {item.widthMm}x{item.heightMm}mm · {item.columns} {t("labelSettings.columnsShort")} · {item.isActive ? t("labelSettings.active") : t("labelSettings.inactive")}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px] max-lg:gap-ios-section">
          <div className="order-1 space-y-4 max-lg:space-y-ios-section">
            <Panel>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("labelSettings.templateName")}><input value={selected.name} onChange={(event) => patch({ name: event.target.value })} className={inputCls} /></Field>
                <Field label={t("labelSettings.sortOrder")}><NumberInput value={selected.sortOrder} min={0} max={9999} onChange={(value) => patch({ sortOrder: value ?? selected.sortOrder })} className={inputCls} /></Field>
              </div>
              <div className="mt-3 max-lg:mt-2">
                <TemplateOptionRow label={t("labelSettings.defaultTemplate")} checked={selected.isDefault} onChange={(checked) => patch({ isDefault: checked })} />
              </div>
            </Panel>

            <Panel title={t("labelSettings.sizeSection")}>
              <div className="mb-3 flex flex-wrap gap-2">
                {BUILT_IN_LABEL_TEMPLATES.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => patch({
                      widthMm: preset.widthMm,
                      heightMm: preset.heightMm,
                      columns: preset.columns,
                      gapMm: preset.gapMm,
                      barcodeHeightMm: preset.barcodeHeightMm,
                      barcodeQuietMm: preset.barcodeQuietMm,
                      fontScale: preset.fontScale,
                    })}
                    data-button-radius="pill"
                    className="min-h-11 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-surface-2 min-w-11 max-lg:!rounded-full max-lg:border-ios-stroke/40 max-lg:px-3.5 max-lg:text-[15px] max-lg:text-ios-accent"
                  >
                    {preset.widthMm}x{preset.heightMm}mm
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-4 max-lg:grid-cols-2">
                <Field label={t("labelSettings.widthMm")}><NumberInput value={selected.widthMm} min={10} max={120} step={1} onChange={(value) => patch({ widthMm: value ?? selected.widthMm })} className={inputCls} /></Field>
                <Field label={t("labelSettings.heightMm")}><NumberInput value={selected.heightMm} min={8} max={80} step={1} onChange={(value) => patch({ heightMm: value ?? selected.heightMm })} className={inputCls} /></Field>
                <Field label={t("labelSettings.columns")}><NumberInput value={selected.columns} min={1} max={6} step={1} onChange={(value) => patch({ columns: Math.round(value ?? selected.columns) })} className={inputCls} /></Field>
                <Field label={t("labelSettings.gapMm")}><NumberInput value={selected.gapMm} min={0} max={20} step={0.5} decimals={2} onChange={(value) => patch({ gapMm: value ?? selected.gapMm })} className={inputCls} /></Field>
                <Field label={t("labelSettings.barcodeHeightMm")}><NumberInput value={selected.barcodeHeightMm} min={6} max={40} step={0.5} decimals={2} onChange={(value) => patch({ barcodeHeightMm: value ?? selected.barcodeHeightMm })} className={inputCls} /></Field>
                <Field label={t("labelSettings.barcodeQuietMm")}><NumberInput value={selected.barcodeQuietMm} min={0} max={10} step={0.5} decimals={2} onChange={(value) => patch({ barcodeQuietMm: value ?? selected.barcodeQuietMm })} className={inputCls} /></Field>
                <Field label={t("labelSettings.fontScale")}><NumberInput value={selected.fontScale} min={0.75} max={1.5} step={0.05} decimals={2} onChange={(value) => patch({ fontScale: value ?? selected.fontScale })} className={inputCls} /></Field>
              </div>
            </Panel>

            <Panel title={t("labelSettings.contentSection")}>
              <TemplateOptionList>
                {TOGGLES.map((key) => (
                  <TemplateOptionRow key={key} label={t(`labelSettings.toggles.${key}`)} checked={Boolean(selected[key])} onChange={(checked) => patch({ [key]: checked })} />
                ))}
              </TemplateOptionList>
            </Panel>

            <TemplateStatus msg={msg} />

            <div className="sticky bottom-0 z-10 -mx-3 flex flex-wrap items-center gap-2 border-t border-border bg-surface/95 px-3 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none max-lg:hidden">
              <button type="button" onClick={save} disabled={pending} aria-label={t("common.save")} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary-600 px-4 text-sm font-semibold text-white disabled:opacity-50 min-w-11">
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {t("common.save")}
              </button>
              <button type="button" onClick={duplicate} disabled={!persisted || pending} aria-label={t("labelSettings.duplicate")} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold disabled:opacity-50 min-w-11">
                <Copy className="h-4 w-4" />
                {t("labelSettings.duplicate")}
              </button>
              <button type="button" onClick={makeDefault} disabled={!persisted || selected.isDefault || pending} aria-label={t("labelSettings.setDefault")} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold disabled:opacity-50 min-w-11">
                <Star className="h-4 w-4" />
                {t("labelSettings.setDefault")}
              </button>
              <button type="button" onClick={deactivate} disabled={!persisted || selected.isDefault || pending} aria-label={t("labelSettings.deactivate")} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-er/40 px-4 text-sm font-semibold text-er disabled:opacity-50 min-w-11">
                <EyeOff className="h-4 w-4" />
                {t("labelSettings.deactivate")}
              </button>
              {msg && <span className={cn("text-sm font-medium", msg.ok ? "text-ok" : "text-er")}>{msg.text}</span>}
            </div>
          </div>

          <div className="order-2 min-w-0">
            <p className="mb-2 text-xs font-semibold text-slate-500 max-lg:px-1 max-lg:text-[13px] max-lg:text-ios-label-secondary">{t("labelSettings.preview")}</p>
            <div className="overflow-auto rounded-card border border-border bg-slate-200 p-4 dark:bg-slate-950 max-lg:rounded-[22px] max-lg:border-0">
              <div
                className="overflow-hidden border border-slate-300 bg-white p-[2mm] text-slate-950 shadow-sm"
                style={{ width: `${selected.widthMm}mm`, height: `${selected.heightMm}mm` }}
              >
                {selected.showStoreName && <div className="truncate text-center font-bold uppercase tracking-wide text-slate-500" style={{ fontSize: `${6.5 * selected.fontScale}px` }}>Hải Đăng POS</div>}
                {selected.showName && <div className="line-clamp-2 font-bold leading-tight" style={{ fontSize: `${10 * selected.fontScale}px` }}>Xi mang PCB40</div>}
                <div className="mt-[1mm] flex items-center justify-between gap-1" style={{ fontSize: `${8 * selected.fontScale}px` }}>
                  {selected.showSku && <span className="truncate font-mono text-slate-500">XM-PCB40</span>}
                  {selected.showUnit && <span className="shrink-0 text-slate-500">bao</span>}
                  {selected.showPrice && <span className="shrink-0 font-semibold">92.000 ₫</span>}
                </div>
                <div className="mt-[1mm] flex items-stretch overflow-hidden bg-white" style={{ height: `${selected.barcodeHeightMm}mm`, paddingInline: `${selected.barcodeQuietMm}mm` }}>
                  {Array.from({ length: 42 }).map((_, index) => (
                    <span key={index} className={index % 2 === 0 ? "bg-slate-950" : "bg-white"} style={{ width: `${index % 5 === 0 ? 3 : 1}px` }} />
                  ))}
                </div>
                {selected.showBarcodeText && (
                  <div className="mt-[1mm] flex items-center justify-between gap-1 font-medium text-slate-600" style={{ fontSize: `${7 * selected.fontScale}px` }}>
                    <span>{t("products.labels.barcodeValue")}</span>
                    <span className="truncate font-mono text-slate-950">893000000001</span>
                  </div>
                )}
              </div>
              <p className="mt-3 text-xs text-slate-500">
                {selected.widthMm}x{selected.heightMm}mm · {selected.columns} {t("labelSettings.columnsShort")} · {selected.gapMm}mm
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
    </>
  );
}
