"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Sun, Moon, Monitor } from "lucide-react";
import { MODE_COOKIE, modes, type Mode } from "@/lib/theme/config";
import { persistAppearancePreference } from "@/lib/theme/client-preference";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const ICONS = { light: Sun, dark: Moon, system: Monitor } as const;

/** DOM mutation tách ra module-scope cho react-compiler. */
function applyDomMode(resolved: "light" | "dark") {
  document.documentElement.setAttribute("data-mode", resolved);
}

export function ModeSwitcher({ current }: { current: Mode }) {
  const t = useTranslations();
  const [active, setActive] = useState<Mode>(current);

  function pick(m: Mode) {
    setActive(m);
    // áp ngay không chờ server (system → resolve theo OS)
    const resolved = m === "system"
      ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : m;
    applyDomMode(resolved);
    persistAppearancePreference(MODE_COOKIE, m);
  }

  return (
    <div className="flex bg-surface-2 rounded-lg p-0.5 gap-0.5">
      {modes.map((m) => {
        const Icon = ICONS[m];
        return (
          <Button
            key={m}
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => pick(m)}
            title={t(`theme.mode.${m}`)}
            className={cn(
              "h-11 flex-1 rounded-md px-2 text-xs font-medium lg:h-8",
              active === m
                ? "bg-surface text-slate-900 dark:text-slate-100 shadow-sm"
                : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            )}
          >
            <Icon className="w-3.5 h-3.5" />
          </Button>
        );
      })}
    </div>
  );
}
