"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useModalLayer } from "@/components/ui/use-modal-layer";

type ConfirmVariant = "default" | "destructive" | "warning";

type DialogOptions = {
  title?: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
};

export type DialogChoice = { value: string; label: string; description?: string };

type DialogState = DialogOptions & {
  mode: "confirm" | "alert";
  choices?: DialogChoice[];
};

type ConfirmDialogContextValue = {
  confirm: (options: DialogOptions | string) => Promise<boolean>;
  alert: (options: Omit<DialogOptions, "cancelLabel"> | string) => Promise<void>;
  /** Confirm with one of several options; resolves to its value, or null when dismissed. */
  choose: (options: DialogOptions & { choices: DialogChoice[]; defaultChoice?: string }) => Promise<string | null>;
};

const ConfirmDialogContext = createContext<ConfirmDialogContextValue | null>(null);

function normalizeOptions(options: DialogOptions | string): DialogOptions {
  return typeof options === "string" ? { description: options } : options;
}

export function ConfirmDialogProvider({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const [state, setState] = useState<DialogState | null>(null);
  const resolveRef = useRef<((confirmed: boolean) => void) | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const choiceRef = useRef<string | null>(null);
  const selectChoice = useCallback((value: string | null) => {
    choiceRef.current = value;
    setChoice(value);
  }, []);

  const close = useCallback((confirmed: boolean) => {
    resolveRef.current?.(confirmed);
    resolveRef.current = null;
    setState(null);
  }, []);

  const open = useCallback((mode: DialogState["mode"], options: DialogOptions & { choices?: DialogChoice[] }) => {
    resolveRef.current?.(false);

    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
      setState({ mode, ...options });
    });
  }, []);

  const confirm = useCallback<ConfirmDialogContextValue["confirm"]>(
    (options) => open("confirm", normalizeOptions(options)),
    [open],
  );

  const alert = useCallback<ConfirmDialogContextValue["alert"]>(
    async (options) => {
      await open("alert", normalizeOptions(options));
    },
    [open],
  );

  const choose = useCallback<ConfirmDialogContextValue["choose"]>(
    async ({ defaultChoice, ...options }) => {
      selectChoice(defaultChoice ?? options.choices[0]?.value ?? null);
      const confirmed = await open("confirm", options);
      return confirmed ? choiceRef.current : null;
    },
    [open, selectChoice],
  );

  const dialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({ open: state !== null, onEscape: () => close(false), elementRef: dialogRef });

  const variant = state?.variant ?? "default";
  const destructive = variant === "destructive";
  const warning = variant === "warning";
  const Icon = destructive || warning ? AlertTriangle : Info;

  return (
    <ConfirmDialogContext.Provider value={{ confirm, alert, choose }}>
      {children}
      {state && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-[2px]"
          onMouseDown={() => close(false)}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="app-confirm-title"
            aria-describedby="app-confirm-desc"
            className="w-full max-w-md overflow-hidden rounded-card border border-border bg-surface shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start gap-3 border-b border-border-soft px-4 py-4">
              <div
                className={cn(
                  "mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg",
                  destructive && "bg-red-50 text-er dark:bg-red-950/40",
                  warning && "bg-amber-50 text-warn dark:bg-amber-950/40",
                  !destructive && !warning && "bg-primary-50 text-primary-600 dark:bg-primary-950/40",
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="app-confirm-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {state.title ?? t(state.mode === "alert" ? "common.error" : "common.confirm")}
                </h2>
                <p id="app-confirm-desc" className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {state.description}
                </p>
                {state.choices && (
                  <div role="radiogroup" aria-labelledby="app-confirm-title" className="mt-3 space-y-2">
                    {state.choices.map((option) => {
                      const selected = option.value === choice;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => selectChoice(option.value)}
                          className={cn(
                            "flex min-h-11 w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition",
                            selected ? "border-primary-600 bg-primary-50 dark:bg-primary-950/40" : "border-border hover:bg-surface-2",
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border-2",
                              selected ? "border-primary-600" : "border-slate-300 dark:border-slate-600",
                            )}
                          >
                            {selected && <span className="h-1.5 w-1.5 rounded-full bg-primary-600" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{option.label}</span>
                            {option.description && (
                              <span className="mt-0.5 block text-xs leading-5 text-slate-500 dark:text-slate-400">{option.description}</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => close(false)}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-surface-2 hover:text-slate-700 dark:hover:text-slate-200 lg:h-8 lg:w-8"
                aria-label={t("common.close")}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-wrap justify-end gap-2 px-4 py-3">
              {state.mode === "confirm" && (
                <Button type="button" variant="outline" size="sm" onClick={() => close(false)}>
                  {state.cancelLabel ?? t("common.cancel")}
                </Button>
              )}
              <Button
                type="button"
                variant={destructive ? "destructive" : "default"}
                size="sm"
                onClick={() => close(true)}
              >
                {state.confirmLabel ?? t(state.mode === "alert" ? "common.close" : "common.confirm")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </ConfirmDialogContext.Provider>
  );
}

export function useConfirmDialog() {
  const context = useContext(ConfirmDialogContext);
  if (!context) throw new Error("useConfirmDialog must be used inside ConfirmDialogProvider");
  return context;
}
