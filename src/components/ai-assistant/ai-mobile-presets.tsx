"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, Sparkles } from "lucide-react";
import { MobileActionSheet } from "@/components/mobile-detail-nav";
import { cn } from "@/lib/utils";
import type { AssistantActionPreset } from "./types";

/**
 * Phones: iOS NativeAIAssistantView preset strip. "Free chat", the primary
 * actions and "More actions" as 36pt capsules in one horizontal row; more
 * actions open as a grouped sheet.
 */
export function AiMobilePresetChips({
  presets,
  activePreset,
  busy,
  onFreeChat,
  onSelect,
}: {
  presets: AssistantActionPreset[];
  activePreset: AssistantActionPreset | null;
  busy: boolean;
  onFreeChat: () => void;
  onSelect: (preset: AssistantActionPreset) => void;
}) {
  const t = useTranslations();
  const [moreOpen, setMoreOpen] = useState(false);
  const primary = presets.filter((preset) => preset.placement === "primary");
  const secondary = presets.filter((preset) => preset.placement === "secondary");
  const groups = [...new Set(secondary.map((preset) => preset.group))];
  const chip = (selected: boolean) => cn(
    "inline-flex h-9 !min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-ios-stroke/50 px-3 text-[15px] font-semibold",
    selected ? "bg-ios-accent/12 text-ios-accent" : "bg-canvas text-ios-label-secondary",
  );

  return (
    <div className="shrink-0 border-b border-ios-stroke/40 bg-surface lg:hidden">
      <div className="flex gap-2 overflow-x-auto px-ios-inset py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button type="button" data-button-radius="pill" disabled={busy} onClick={onFreeChat} aria-pressed={!activePreset} className={chip(!activePreset)}>
          <Sparkles className="size-4" aria-hidden="true" />
          {t("ai.mobile.freeChat")}
        </button>
        {primary.map((preset) => {
          const Icon = preset.icon;
          const selected = activePreset?.id === preset.id;
          return (
            <button key={preset.id} type="button" data-button-radius="pill" disabled={busy} onClick={() => onSelect(preset)} aria-pressed={selected} className={chip(selected)}>
              <Icon className="size-4" aria-hidden="true" />
              {preset.label}
            </button>
          );
        })}
        {secondary.length > 0 && (
          <button
            type="button"
            data-button-radius="pill"
            disabled={busy}
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            className={chip(Boolean(activePreset && activePreset.placement === "secondary"))}
          >
            <ChevronDown className="size-4" aria-hidden="true" />
            {t("ai.mobile.moreActions")}
          </button>
        )}
      </div>
      <MobileActionSheet open={moreOpen} onClose={() => setMoreOpen(false)} title={t("ai.mobile.moreActions")}>
        <div className="space-y-ios-section">
          {groups.map((group) => (
            <section key={group}>
              <h3 className="px-1 pb-1.5 text-[13px] uppercase text-ios-label-secondary">{t(`ai.actionGroups.${group}`)}</h3>
              <div className="overflow-hidden rounded-[14px] bg-surface">
                {secondary.filter((preset) => preset.group === group).map((preset) => {
                  const Icon = preset.icon;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-menu-action
                      onClick={() => onSelect(preset)}
                      className="flex w-full items-center gap-3 border-b border-ios-stroke/40 px-4 py-2.5 text-left last:border-b-0 active:bg-black/[0.04]"
                    >
                      <Icon className="size-5 shrink-0 text-ios-accent" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px] font-semibold">{preset.label}</span>
                        <span className="block text-[12px] text-ios-label-secondary">{preset.description}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </MobileActionSheet>
    </div>
  );
}
