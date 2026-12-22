"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2, Plus, X } from "lucide-react";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { settleAction } from "@/lib/settle-action";
import { createTrip, markStopDelivered, startTrip } from "@/lib/actions/delivery";

export function TripCreate({ orders }: { orders: { id: string; label: string }[] }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [vehicle, setVehicle] = useState("");
  const [driver, setDriver] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!vehicle.trim() || !driver.trim() || selected.length === 0 || busy) return;
    setBusy(true);
    setError("");
    const res = await settleAction(createTrip({ vehicle, driver, orderIds: selected }));
    setBusy(false);
    if (res.ok) {
      setOpen(false); setVehicle(""); setDriver(""); setSelected([]);
      router.refresh();
    } else setError(t(res.error as never));
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center gap-2 px-4 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium min-w-11">
        <Plus className="w-4 h-4" />
        {t("delivery.createTrip")}
      </button>
    );
  }

  const cls = "min-h-11 px-3 py-2 text-sm rounded-lg border border-border bg-surface lg:min-h-0 min-w-11 lg:min-w-0";
  return (
    <div className="bg-surface border border-border rounded-card p-4 w-full max-w-xl space-y-3">
      <div className="flex justify-between items-center">
        <b className="text-sm">{t("delivery.createTrip")}</b>
        <button onClick={() => setOpen(false)} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400"><X className="w-4 h-4" /></button>
      </div>
      <div className="flex gap-2">
        <input value={vehicle} onChange={(e) => setVehicle(e.target.value)} placeholder={`${t("delivery.vehicle")} *`} className={`${cls} flex-1`} />
        <input value={driver} onChange={(e) => setDriver(e.target.value)} placeholder={`${t("delivery.driver")} *`} className={`${cls} flex-1`} />
      </div>
      <div className="max-h-52 overflow-auto border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-border-soft">
        {orders.length === 0 && <p className="p-4 text-sm text-slate-400">{t("delivery.noOrders")}</p>}
        {orders.map((o) => (
          <label key={o.id} className="flex min-h-11 min-w-11 items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-surface-2 lg:min-h-0 lg:min-w-0">
            <Checkbox
              checked={selected.includes(o.id)}
              onChange={(e) => setSelected((s) => e.target.checked ? [...s, o.id] : s.filter((x) => x !== o.id))}
            />
            <span className="truncate">{o.label}</span>
          </label>
        ))}
      </div>
      {error && <p className="text-xs text-er">{error}</p>}
      <button onClick={submit} disabled={busy || !vehicle.trim() || !driver.trim() || selected.length === 0}
        className="px-4 py-2 rounded-lg bg-primary-600 text-white text-sm font-medium disabled:opacity-50 inline-flex items-center gap-2 min-h-11 min-w-11 lg:min-h-0 lg:min-w-0">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        {t("delivery.createTripBtn", { count: selected.length })}
      </button>
    </div>
  );
}

export function TripStart({ tripId }: { tripId: string }) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => { setBusy(true); const r = await settleAction(startTrip(tripId)); setBusy(false); if (r.ok) router.refresh(); else await dialog.alert({ description: t(r.error as never), variant: "warning" }); }}
      disabled={busy}
      className="min-h-11 rounded-lg bg-primary-600 px-3 text-xs font-medium text-white disabled:opacity-50 min-w-11"
    >
      {t("delivery.start")}
    </button>
  );
}

export function StopActions({ stopId }: { stopId: string }) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [busy, setBusy] = useState(false);
  return (
    <button
      onClick={async () => { setBusy(true); const r = await settleAction(markStopDelivered(stopId)); setBusy(false); if (r.ok) router.refresh(); else await dialog.alert({ description: t(r.error as never), variant: "warning" }); }}
      disabled={busy}
      className="min-h-11 whitespace-nowrap rounded-lg border border-emerald-300 px-3 text-xs font-medium text-ok disabled:opacity-50 hover:bg-emerald-50 dark:border-emerald-800 dark:hover:bg-emerald-950/40 min-w-11"
    >
      ✓ {t("delivery.markDelivered")}
    </button>
  );
}
