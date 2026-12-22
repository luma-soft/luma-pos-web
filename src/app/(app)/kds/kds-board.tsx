"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { ChefHat, Check, Clock, CheckCheck } from "lucide-react";
import { settleAction } from "@/lib/settle-action";
import { cn } from "@/lib/utils";
import { setTicketItemStatus, serveTicket } from "@/lib/actions/kitchen";
import type { KdsItemStatus } from "@/lib/data/kitchen";

type Item = { id: string; productName: string; quantity: number; modifiers: { label: string; priceDelta: number }[]; note: string | null; status: KdsItemStatus };
type Ticket = { id: string; tableName: string; round: number; createdAtMs: number; items: Item[] };

const NEXT: Record<KdsItemStatus, KdsItemStatus | null> = { pending: "preparing", preparing: "ready", ready: "served", served: null };

function elapsed(ms: number, now: number) {
  const min = Math.floor((now - ms) / 60000);
  if (min < 60) return `${min}'`;
  return `${Math.floor(min / 60)}h${min % 60}`;
}

export function KdsBoard({ tickets }: { tickets: Ticket[] }) {
  const t = useTranslations();
  const [, start] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const [activeTickets, setActiveTickets] = useState(tickets);
  const refreshInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(tick);
  }, []);

  const refreshTickets = useCallback(async () => {
    if (!mountedRef.current || refreshInFlightRef.current || document.visibilityState !== "visible") return;
    refreshInFlightRef.current = true;
    try {
      const response = await fetch("/api/kds/active-tickets", { cache: "no-store" });
      if (!response.ok) return;
      const result = await response.json() as { tickets?: Ticket[] };
      if (mountedRef.current && Array.isArray(result.tickets)) setActiveTickets(result.tickets);
    } catch {
      // Keep showing the last loaded board during a temporary network error.
    } finally {
      refreshInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const interval = window.setInterval(() => { void refreshTickets(); }, 30_000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void refreshTickets();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);
    window.addEventListener("focus", refreshWhenVisible);
    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      window.removeEventListener("focus", refreshWhenVisible);
    };
  }, [refreshTickets]);

  function advance(itemId: string, status: KdsItemStatus) { start(async () => { await settleAction(setTicketItemStatus(itemId, status)); void refreshTickets(); }); }
  function serveAll(ticketId: string) { start(async () => { await settleAction(serveTicket(ticketId)); void refreshTickets(); }); }

  if (activeTickets.length === 0) {
    return <div className="bg-surface border border-dashed border-border rounded-card p-16 text-center text-slate-400"><ChefHat className="w-10 h-10 mx-auto mb-3 opacity-60" /><p className="font-medium">{t("kds.empty")}</p></div>;
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 items-start">
      {activeTickets.map((tk) => {
        const min = (now - tk.createdAtMs) / 60000;
        const head = min > 10 ? "border-er bg-er/5" : min > 5 ? "border-warn bg-warn/5" : "border-border";
        return (
          <div key={tk.id} className={cn("bg-surface border rounded-card shadow-e1 overflow-hidden", head)}>
            <div className="px-3 py-2 border-b border-border flex items-center justify-between">
              <div className="font-bold text-sm">{tk.tableName} <span className="text-slate-400 font-normal">#{tk.round}</span></div>
              <span className={cn("text-xs font-mono flex items-center gap-1", min > 10 ? "text-er" : min > 5 ? "text-warn" : "text-slate-400")}><Clock className="w-3 h-3" />{elapsed(tk.createdAtMs, now)}</span>
            </div>
            <div className="divide-y divide-border-soft">
              {tk.items.map((it) => {
                const next = NEXT[it.status];
                return (
                  <div key={it.id} className="px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm flex items-center gap-1.5"><span className="font-mono text-primary-600">{it.quantity}×</span><span className="truncate">{it.productName}</span></div>
                        {it.modifiers.length > 0 && <div className="text-[11px] text-slate-500">{it.modifiers.map((m) => m.label).join(", ")}</div>}
                        {it.note && <div className="text-[11px] text-warn">“{it.note}”</div>}
                      </div>
                      <span className={cn("shrink-0 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full", it.status === "pending" ? "bg-surface-2 text-slate-500" : it.status === "preparing" ? "bg-in-soft text-in" : "bg-ok-soft text-ok")}>{t(`kds.status.${it.status}`)}</span>
                    </div>
                    {next && (
                      <button onClick={() => advance(it.id, next)} className="mt-1.5 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-primary-600 px-2 text-xs font-semibold text-white active:scale-[0.98]">
                        <Check className="w-3.5 h-3.5" />{t(`kds.action.${it.status}`)}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <button onClick={() => serveAll(tk.id)} className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-border px-3 text-xs font-semibold text-slate-500 hover:bg-surface-2"><CheckCheck className="w-3.5 h-3.5" />{t("kds.serveAll")}</button>
          </div>
        );
      })}
    </div>
  );
}
