"use client";

import { NumberInput } from "@/components/ui/number-input";
import { MoneyInput } from "@/components/ui/money-input";

import { Checkbox } from "@/components/ui/checkbox";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, useRef } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ArrowLeft, Check, CircleAlert, Copy, Database, Network, Pencil, Printer, RotateCcw, Server, ShieldCheck, X } from "lucide-react";
import type { HikvisionQuoteProduct } from "@/lib/data/hikvision-quote";
import { CAMERA_IP_QUOTE_LEGACY_SKUS } from "@/lib/data/camera-ip-quote";
import { cameraQuotePrice, resolveCameraIpQuoteDefaults } from "@/lib/camera-quote-settings";
import type { CameraQuoteSettings } from "@/lib/camera-quote-settings";
import { formatCurrency } from "@/lib/utils";
import { useModalLayer } from "@/components/ui/use-modal-layer";
import { printWindow } from "@/lib/print/print-window";

type SystemSize = "4" | "8" | "16";
type CameraType = "bullet2" | "bullet4" | "dome4" | "ptz4";
type PoeMethod = "nvr" | "switch";
type StorageDays = "7" | "15" | "30";
type QuoteLineItem = { id: string; sku?: string; label: string; model: string; quantity: number; total: number; unitPrice: number; unavailable: boolean };

const SKU = {
  camera: CAMERA_IP_QUOTE_LEGACY_SKUS.camera,
  nvr: {
    "4": { nvr: CAMERA_IP_QUOTE_LEGACY_SKUS.recorder["4:nvr"], switch: CAMERA_IP_QUOTE_LEGACY_SKUS.recorder["4:switch"] },
    "8": { nvr: CAMERA_IP_QUOTE_LEGACY_SKUS.recorder["8:nvr"], switch: CAMERA_IP_QUOTE_LEGACY_SKUS.recorder["8:switch"] },
    "16": { nvr: CAMERA_IP_QUOTE_LEGACY_SKUS.recorder["16:nvr"], switch: CAMERA_IP_QUOTE_LEGACY_SKUS.recorder["16:switch"] },
  },
  switch: CAMERA_IP_QUOTE_LEGACY_SKUS.switch,
  storage: CAMERA_IP_QUOTE_LEGACY_SKUS.storage,
  materials: CAMERA_IP_QUOTE_LEGACY_SKUS.material,
  installation: CAMERA_IP_QUOTE_LEGACY_SKUS.installation,
  ups: CAMERA_IP_QUOTE_LEGACY_SKUS.ups,
  cable: CAMERA_IP_QUOTE_LEGACY_SKUS.cable,
  rack: CAMERA_IP_QUOTE_LEGACY_SKUS.rack,
  monitor: CAMERA_IP_QUOTE_LEGACY_SKUS.monitor,
  surge: CAMERA_IP_QUOTE_LEGACY_SKUS.surge,
} as const;

const POE_WATTS_PER_CAMERA: Record<CameraType, number> = { bullet2: 6.5, bullet4: 6.5, dome4: 6.5, ptz4: 12 };
const POE_BUDGET_WATTS: Record<PoeMethod, Record<SystemSize, number>> = {
  nvr: { "4": 36, "8": 75, "16": 200 },
  switch: { "4": 35, "8": 80, "16": 230 },
};
const subscribeToNothing = () => () => {};

function canvasLines(context: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  if (line) lines.push(line);
  return lines;
}

function storageSize(size: SystemSize, cameraType: CameraType, days: StorageDays): "1" | "2" | "4" | "6" {
  const multiplier = cameraType === "bullet2" ? 1 : cameraType === "ptz4" ? 3 : 1.75;
  const required = Number(size) * multiplier * Number(days);
  if (required <= 60) return "1";
  if (required <= 150) return "2";
  if (required <= 300) return "4";
  return "6";
}

export function HikvisionQuoteClient({ backLabel, catalogReady, cameraQuoteSettings, products }: { backLabel: string; catalogReady: boolean; cameraQuoteSettings: CameraQuoteSettings; products: HikvisionQuoteProduct[] }) {
  const t = useTranslations("cameraQuotePage.hikvision");
  const [systemSize, setSystemSize] = useState<SystemSize>("4");
  const [cameraType, setCameraType] = useState<CameraType>("bullet4");
  const [poeMethod, setPoeMethod] = useState<PoeMethod>("nvr");
  const [storageDays, setStorageDays] = useState<StorageDays>("15");
  const [includeUps, setIncludeUps] = useState(false);
  const [includeRack, setIncludeRack] = useState(false);
  const [includeMonitor, setIncludeMonitor] = useState(false);
  const [includeSurge, setIncludeSurge] = useState(false);
  const [cableMeters, setCableMeters] = useState(60);
  const [notice, setNotice] = useState("");
  const [temporaryPrices, setTemporaryPrices] = useState<Record<string, number>>({});
  const [editingPrice, setEditingPrice] = useState<QuoteLineItem | null>(null);
  const priceDialogRef = useRef<HTMLDivElement>(null);
  useModalLayer({ open: editingPrice !== null, onEscape: () => setEditingPrice(null), elementRef: priceDialogRef });
  const [temporaryPriceValue, setTemporaryPriceValue] = useState<number | null>(null);
  const printReady = useSyncExternalStore(subscribeToNothing, () => true, () => false);
  const bySku = useMemo(() => new Map(products.map((product) => [product.sku, product])), [products]);
  const byId = useMemo(() => new Map(products.map((product) => [product.id, product])), [products]);
  const product = useCallback((sku: string) => bySku.get(sku), [bySku]);
  const ipDefaults = useMemo(
    () => resolveCameraIpQuoteDefaults(products, cameraQuoteSettings.ipQuote),
    [cameraQuoteSettings.ipQuote, products],
  );
  const selectedStorage = storageSize(systemSize, cameraType, storageDays);
  const cameraCount = Number(systemSize);
  const hasCatalogGap = !catalogReady;
  const requiredPoeWatts = cameraCount * POE_WATTS_PER_CAMERA[cameraType];
  const poeBudgetWatts = POE_BUDGET_WATTS[poeMethod][systemSize];
  const poeCompatible = requiredPoeWatts <= poeBudgetWatts;
  const priceCheckedAt = products.find((item) => item.specs["Kiểm tra giá"]?.[0])?.specs["Kiểm tra giá"]?.[0];

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const lineItems = useMemo(() => {
    const fromProduct = (label: string, sku: string, quantity = 1, configuredProductId?: string): QuoteLineItem => {
      const item = (configuredProductId ? byId.get(configuredProductId) : undefined) ?? product(sku);
      const itemSku = item?.sku ?? sku;
      const unitPrice = temporaryPrices[itemSku]
        ?? (item ? cameraQuotePrice(item.id, item.retailPrice, cameraQuoteSettings) : 0);
      return { id: itemSku, sku: itemSku, label, model: item?.name ?? sku, quantity, unitPrice, total: unitPrice * quantity, unavailable: !item };
    };
    const recorderKey = `${systemSize}:${poeMethod}`;
    const recorder = ipDefaults.recorders[recorderKey];
    const storage = ipDefaults.storage[selectedStorage];
    const selectedCamera = ipDefaults.cameras[cameraType];
    const selectedSwitch = ipDefaults.switches[systemSize];
    const items = [
      fromProduct(t("items.camera", { count: cameraCount }), SKU.camera[cameraType], cameraCount, selectedCamera?.id),
      fromProduct(t("items.recorder"), SKU.nvr[systemSize][poeMethod], 1, recorder?.id),
      fromProduct(t("items.storage"), SKU.storage[selectedStorage], 1, storage?.id),
      poeMethod === "switch"
        ? fromProduct(t("items.poeSwitch"), SKU.switch[systemSize], 1, selectedSwitch?.id)
        : { id: "poe-integrated", label: t("items.poeIntegrated"), model: recorder?.name ?? SKU.nvr[systemSize].nvr, quantity: 1, unitPrice: 0, total: 0, unavailable: false },
      fromProduct(t("items.materials"), SKU.materials, cameraCount, ipDefaults.material?.id),
      fromProduct(t("items.cable", { meters: cableMeters }), SKU.cable, cableMeters, ipDefaults.cable?.id),
      fromProduct(t("items.installation"), SKU.installation, cameraCount, ipDefaults.installation?.id),
    ];
    if (includeUps) items.push(fromProduct(t("items.ups"), SKU.ups, 1, ipDefaults.ups?.id));
    if (includeRack) items.push(fromProduct(t("items.rack"), SKU.rack, 1, ipDefaults.rack?.id));
    if (includeMonitor) items.push(fromProduct(t("items.monitor"), SKU.monitor, 1, ipDefaults.monitor?.id));
    if (includeSurge) items.push(fromProduct(t("items.surge"), SKU.surge, cameraCount, ipDefaults.surge?.id));
    return items;
  }, [byId, cableMeters, cameraCount, cameraType, cameraQuoteSettings, includeMonitor, includeRack, includeSurge, includeUps, ipDefaults, poeMethod, product, selectedStorage, systemSize, t, temporaryPrices]);

  const hasUnavailableItem = lineItems.some((item) => item.unavailable);
  const total = lineItems.reduce((sum, item) => sum + item.total, 0);
  const optionClass = (selected: boolean) => `rounded-xl border px-3 py-3 text-left text-sm font-bold transition ${selected ? "border-[#078a82] bg-teal-50 text-[#06766f]" : "border-slate-200 bg-white text-slate-700 hover:border-teal-300"}`;

  function openTemporaryPrice(item: QuoteLineItem) {
    if (!item.sku || item.unavailable) return;
    setEditingPrice(item);
    setTemporaryPriceValue(item.unitPrice);
  }

  function saveTemporaryPrice() {
    if (!editingPrice?.sku || temporaryPriceValue === null || !Number.isFinite(temporaryPriceValue) || temporaryPriceValue < 0) {
      return setNotice(t("temporaryPrice.invalid"));
    }
    setTemporaryPrices((current) => ({ ...current, [editingPrice.sku!]: temporaryPriceValue }));
    setEditingPrice(null);
    setNotice(t("temporaryPrice.saved"));
  }

  function resetTemporaryPrices() {
    setTemporaryPrices({});
    setNotice(t("temporaryPrice.resetDone"));
  }

  async function copyQuoteImage() {
    if (hasUnavailableItem) return setNotice(t("copy.unavailable"));
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 1800;
    const context = canvas.getContext("2d");
    if (!context) return setNotice(t("copy.failed"));
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#12364f";
    context.fillRect(0, 0, canvas.width, 36);
    context.fillStyle = "#078a82";
    context.fillRect(0, 0, 280, 36);
    context.fillStyle = "#078a82";
    context.font = "700 22px Arial";
    context.fillText(t("copy.company"), 70, 100);
    context.fillStyle = "#14344d";
    context.font = "800 42px Arial";
    context.fillText(t("copy.title"), 70, 165);
    context.font = "24px Arial";
    context.fillText(t("copy.configuration", { count: cameraCount, type: t(`cameraTypes.${cameraType}`) }), 70, 210);
    context.fillStyle = "#e6f3f3";
    context.fillRect(70, 255, 1260, 62);
    context.fillStyle = "#14344d";
    context.font = "700 23px Arial";
    context.fillText(t("copy.item"), 94, 294);
    context.textAlign = "right";
    context.fillText(t("copy.amount"), 1305, 294);
    context.textAlign = "left";
    let y = 317;
    lineItems.forEach((item) => {
      const modelLines = canvasLines(context, item.model, 900);
      const rowHeight = Math.max(76, 35 + modelLines.length * 24);
      context.fillStyle = "#ffffff";
      context.fillRect(70, y, 1260, rowHeight);
      context.strokeStyle = "#cbd5e1";
      context.lineWidth = 1;
      context.strokeRect(70, y, 1260, rowHeight);
      context.fillStyle = "#14344d";
      context.font = "700 21px Arial";
      context.fillText(item.label, 94, y + 29);
      context.fillStyle = "#64748b";
      context.font = "18px Arial";
      modelLines.forEach((line, index) => context.fillText(line, 94, y + 55 + index * 24));
      context.fillStyle = "#14344d";
      context.font = "700 22px Arial";
      context.textAlign = "right";
      context.fillText(item.total ? formatCurrency(item.total) : t("included"), 1305, y + rowHeight / 2 + 8);
      context.textAlign = "left";
      y += rowHeight;
    });
    context.fillStyle = "#dff1f0";
    context.fillRect(70, y, 1260, 72);
    context.fillStyle = "#14344d";
    context.font = "800 25px Arial";
    context.fillText(t("total"), 94, y + 44);
    context.fillStyle = "#078a82";
    context.font = "800 30px Arial";
    context.textAlign = "right";
    context.fillText(formatCurrency(total), 1305, y + 46);
    context.textAlign = "left";
    context.fillStyle = "#64748b";
    context.font = "17px Arial";
    const noteLines = canvasLines(context, t("copy.note"), 1260);
    noteLines.forEach((line, index) => context.fillText(line, 70, y + 108 + index * 24));
    context.fillText(t("copy.contact"), 70, y + 152 + noteLines.length * 24);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return setNotice(t("copy.failed"));
    const download = () => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `bao-gia-hikvision-${cameraCount}-camera.png`;
      link.click();
      URL.revokeObjectURL(link.href);
    };
    if (navigator.clipboard?.write && typeof ClipboardItem !== "undefined") {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setNotice(t("copy.success", { count: cameraCount }));
      } catch {
        download();
        setNotice(t("copy.downloaded"));
      }
    } else {
      download();
      setNotice(t("copy.downloaded"));
    }
  }

  function printQuote() {
    if (hasUnavailableItem) return setNotice(t("copy.unavailable"));
    document.body.classList.add("hikvision-quote-printing");
    const cleanUp = () => {
      document.body.classList.remove("hikvision-quote-printing");
      window.removeEventListener("afterprint", cleanUp);
    };
    window.addEventListener("afterprint", cleanUp);
    printWindow();
    window.setTimeout(cleanUp, 60_000);
  }

  return (
    <div className="mx-auto max-w-6xl overflow-hidden bg-white shadow-[0_18px_60px_rgba(15,23,42,.14)]">
      <div className="flex h-8 bg-[#12364f]"><div className="w-1/5 bg-[#078a82]" /></div>
      <div className="px-6 py-10 sm:px-10 sm:py-12">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Image src="/brands/hikvision-logo.svg" alt="Hikvision logo" width={220} height={60} className="h-12 w-44 object-contain object-left" />
            <h1 className="mt-5 text-3xl font-black tracking-tight text-[#14344d] sm:text-4xl">{t("title")}</h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-slate-600">{t("description")}</p>
          </div>
          <div className="flex gap-3 sm:max-w-xs sm:flex-col"><button type="button" onClick={copyQuoteImage} className="inline-flex items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white px-4 py-3 text-sm font-bold text-[#078a82] transition hover:bg-teal-50"><Copy className="h-4 w-4" />{t("copy.button")}</button><button type="button" onClick={printQuote} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-[#14344d] transition hover:bg-slate-50"><Printer className="h-4 w-4" />{t("print.button")}</button><div className="rounded-xl border border-teal-100 bg-teal-50 px-4 py-3 text-sm leading-6 text-teal-900"><ShieldCheck className="mb-1 h-5 w-5 text-[#078a82]" />{t("catalogNotice")}</div></div>
        </div>

        {hasCatalogGap && <div className="mt-6 flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"><CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />{t("catalogMissing")}</div>}

        <section className="mt-9 grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)]">
          <aside className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <h2 className="text-base font-extrabold text-[#14344d]">{t("configure")}</h2>
            <fieldset className="mt-5"><legend className="text-sm font-bold text-slate-700">{t("cameraCount")}</legend><div className="mt-3 grid grid-cols-3 gap-3">{(["4", "8", "16"] as SystemSize[]).map((size) => <button key={size} type="button" onClick={() => setSystemSize(size)} className={optionClass(systemSize === size)}>{t("cameras", { count: size })}</button>)}</div></fieldset>
            <fieldset className="mt-6"><legend className="text-sm font-bold text-slate-700">{t("cameraType")}</legend><div className="mt-3 grid grid-cols-2 gap-3">{(["bullet2", "bullet4", "dome4", "ptz4"] as CameraType[]).map((value) => <button key={value} type="button" onClick={() => setCameraType(value)} className={optionClass(cameraType === value)}>{t(`cameraTypes.${value}`)}</button>)}</div></fieldset>
            <fieldset className="mt-6"><legend className="text-sm font-bold text-slate-700">{t("storageDays")}</legend><div className="mt-3 grid grid-cols-3 gap-2">{(["7", "15", "30"] as StorageDays[]).map((days) => <button key={days} type="button" onClick={() => setStorageDays(days)} className={optionClass(storageDays === days)}>{t("days", { count: days })}</button>)}</div><p className="mt-2 text-xs leading-5 text-slate-500">{t("storageHint", { capacity: selectedStorage, count: cameraCount })}</p></fieldset>
            <fieldset className="mt-6"><legend className="text-sm font-bold text-slate-700">{t("poeMethod")}</legend><div className="mt-3 space-y-3">{(["nvr", "switch"] as PoeMethod[]).map((method) => <button key={method} type="button" onClick={() => setPoeMethod(method)} className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left text-sm transition ${poeMethod === method ? "border-[#078a82] bg-teal-50" : "border-slate-200 bg-white hover:border-teal-300"}`}><span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${poeMethod === method ? "border-[#078a82] bg-[#078a82] text-white" : "border-slate-300"}`}>{poeMethod === method && <Check className="h-3.5 w-3.5" />}</span><span><span className="block font-bold text-[#14344d]">{t(`poe.${method}.title`)}</span><span className="mt-1 block leading-5 text-slate-500">{t(`poe.${method}.description`)}</span></span></button>)}</div></fieldset>
            <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm"><Checkbox checked={includeUps} onChange={(event) => setIncludeUps(event.target.checked)} className="mt-0.5 h-4 w-4" /><span><span className="block font-bold text-[#14344d]">{t("ups.title")}</span><span className="mt-1 block leading-5 text-slate-500">{t("ups.description")}</span></span></label>
            <label className="mt-4 block text-sm font-bold text-slate-700">{t("cableMeters")}<NumberInput min={0} decimals={4} thousandSeparator={false} value={cableMeters} onChange={(value) => setCableMeters(value ?? 0)} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal" /></label>
            <div className="mt-4 grid gap-2"><label className="flex cursor-pointer gap-2 text-sm text-slate-700"><Checkbox checked={includeRack} onChange={(event) => setIncludeRack(event.target.checked)}  />{t("accessories.rack")}</label><label className="flex cursor-pointer gap-2 text-sm text-slate-700"><Checkbox checked={includeMonitor} onChange={(event) => setIncludeMonitor(event.target.checked)}  />{t("accessories.monitor")}</label><label className="flex cursor-pointer gap-2 text-sm text-slate-700"><Checkbox checked={includeSurge} onChange={(event) => setIncludeSurge(event.target.checked)}  />{t("accessories.surge")}</label></div>
          </aside>

          <section className="overflow-hidden rounded-2xl border border-slate-200"><div className="flex items-center justify-between gap-3 bg-[#12364f] px-5 py-4 text-white"><div className="flex items-center gap-3"><Server className="h-5 w-5" /><h2 className="font-extrabold">{t("summaryTitle")}</h2></div>{Object.keys(temporaryPrices).length > 0 && <button type="button" onClick={resetTemporaryPrices} className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 px-2.5 py-1.5 text-xs font-bold transition hover:bg-white/10"><RotateCcw className="h-3.5 w-3.5" />{t("temporaryPrice.reset")}</button>}</div><div className="divide-y divide-slate-200">{lineItems.map((item) => <div key={item.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 px-5 py-3.5"><div><p className="font-semibold text-[#14344d]">{item.label}</p><p className="mt-0.5 text-sm text-slate-500">{item.model}</p>{item.sku && temporaryPrices[item.sku] !== undefined && <p className="mt-1 text-xs font-semibold text-[#078a82]">{t("temporaryPrice.active")}</p>}</div><div className="flex self-center items-center gap-2"><p className={`text-right font-bold tabular-nums ${item.unavailable ? "text-amber-700" : "text-[#14344d]"}`}>{item.unavailable ? t("unavailable") : item.total ? formatCurrency(item.total) : t("included")}</p>{item.sku && !item.unavailable && <button type="button" onClick={() => openTemporaryPrice(item)} className="rounded-md p-1.5 text-slate-400 transition hover:bg-teal-50 hover:text-[#078a82]" title={t("temporaryPrice.editAria", { item: item.label })} aria-label={t("temporaryPrice.editAria", { item: item.label })}><Pencil className="h-4 w-4" /></button>}</div></div>)}</div><div className="flex items-center justify-between gap-4 bg-teal-50 px-5 py-4"><div><p className="font-extrabold text-[#14344d]">{t("total")}</p><p className="mt-0.5 text-xs text-slate-500">{t("vatExcluded")}</p></div><p className="text-xl font-black tabular-nums text-[#078a82]">{hasUnavailableItem ? "—" : formatCurrency(total)}</p></div></section>
        </section>

        <section className="mt-5 grid gap-4 sm:grid-cols-2"><div className="rounded-xl border border-slate-200 p-4"><Network className="h-5 w-5 text-[#078a82]" /><h2 className="mt-2 font-extrabold text-[#14344d]">{t("includedTitle")}</h2><p className="mt-1 text-sm leading-6 text-slate-600">{t("includedDescription")}</p></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><Database className="h-5 w-5 text-amber-700" /><h2 className="mt-2 font-extrabold text-amber-900">{t("actualCostTitle")}</h2><p className="mt-1 text-sm leading-6 text-amber-900/80">{t("actualCostDescription")}</p></div></section>
        <section className={`mt-4 rounded-xl border p-4 ${poeCompatible ? "border-teal-200 bg-teal-50" : "border-amber-200 bg-amber-50"}`}><h2 className={`font-extrabold ${poeCompatible ? "text-teal-900" : "text-amber-900"}`}>{t("compatibility.title")}</h2><p className={`mt-1 text-sm leading-6 ${poeCompatible ? "text-teal-900/80" : "text-amber-900/80"}`}>{t(poeCompatible ? "compatibility.ok" : "compatibility.warning", { required: requiredPoeWatts, budget: poeBudgetWatts })}</p></section>
        <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4"><h2 className="font-extrabold text-[#14344d]">{t("commercial.title")}</h2><dl className="mt-3 grid gap-3 text-sm leading-6 text-slate-600 sm:grid-cols-2"><div><dt className="font-bold text-slate-700">{t("commercial.vat.label")}</dt><dd>{t("commercial.vat.value")}</dd></div><div><dt className="font-bold text-slate-700">{t("commercial.warranty.label")}</dt><dd>{t("commercial.warranty.value")}</dd></div><div><dt className="font-bold text-slate-700">{t("commercial.validity.label")}</dt><dd>{t("commercial.validity.value")}</dd></div><div><dt className="font-bold text-slate-700">{t("commercial.leadTime.label")}</dt><dd>{t("commercial.leadTime.value")}</dd></div></dl><p className="mt-3 border-t border-slate-200 pt-3 text-xs leading-5 text-slate-500">{t("priceReference", { checkedAt: priceCheckedAt ?? t("priceReferencePending") })}</p></section>
        <Link href="/camera-quote" className="mt-8 inline-flex items-center gap-2 text-sm font-bold text-[#078a82]"><ArrowLeft className="h-4 w-4" /> {backLabel}</Link>
      </div>
      {notice && <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl bg-[#12364f] px-5 py-3 text-sm font-bold text-white shadow-xl" role="status">{notice}</div>}
      {editingPrice && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" role="presentation"><div ref={priceDialogRef} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" role="dialog" aria-modal="true" aria-labelledby="temporary-price-title"><div className="flex items-start justify-between gap-4"><div><h2 id="temporary-price-title" className="text-lg font-extrabold text-[#14344d]">{t("temporaryPrice.title")}</h2><p className="mt-1 text-sm leading-6 text-slate-500">{t("temporaryPrice.description")}</p></div><button type="button" onClick={() => setEditingPrice(null)} className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700" aria-label={t("temporaryPrice.cancel")}><X className="h-5 w-5" /></button></div><div className="mt-5 rounded-xl bg-slate-50 p-4"><p className="font-bold text-[#14344d]">{editingPrice.label}</p><p className="mt-1 text-sm text-slate-500">{editingPrice.model}</p><p className="mt-2 text-xs font-semibold text-slate-500">{t("temporaryPrice.quantity", { count: editingPrice.quantity })}</p></div><label className="mt-5 block text-sm font-bold text-slate-700">{t("temporaryPrice.unitPrice")}<MoneyInput min={0} step={1000} value={temporaryPriceValue} onChange={setTemporaryPriceValue} className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold tabular-nums text-[#14344d] outline-none focus:border-[#078a82] focus:ring-2 focus:ring-teal-100" autoFocus /></label><p className="mt-3 text-sm text-slate-600">{t("temporaryPrice.lineTotal", { total: formatCurrency((temporaryPriceValue ?? 0) * editingPrice.quantity) })}</p><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => setEditingPrice(null)} className="rounded-lg px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-100">{t("temporaryPrice.cancel")}</button><button type="button" onClick={saveTemporaryPrice} className="rounded-lg bg-[#078a82] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#06766f]">{t("temporaryPrice.save")}</button></div></div></div>}
      {printReady && createPortal(<article className="hikvision-quote-print-root bg-white p-10 text-slate-900"><div className="h-6 bg-[#12364f]"><div className="h-full w-1/5 bg-[#078a82]" /></div><header className="border-b border-slate-200 px-2 py-8"><p className="text-lg font-bold tracking-[0.2em] text-[#078a82]">{t("copy.company")}</p><h1 className="mt-3 text-3xl font-black text-[#14344d]">{t("copy.title")}</h1><p className="mt-2 text-base text-slate-600">{t("copy.configuration", { count: cameraCount, type: t(`cameraTypes.${cameraType}`) })}</p></header><table className="mt-7 w-full border-collapse text-sm"><thead><tr className="bg-[#12364f] text-left text-white"><th className="p-3">{t("copy.item")}</th><th className="p-3 text-right">{t("copy.amount")}</th></tr></thead><tbody>{lineItems.map((item) => <tr key={item.label} className="border-b border-slate-200"><td className="p-3"><p className="font-bold">{item.label}</p><p className="mt-1 text-slate-500">{item.model}</p></td><td className="p-3 text-right font-bold">{item.total ? formatCurrency(item.total) : t("included")}</td></tr>)}</tbody><tfoot><tr className="bg-teal-50"><td className="p-4 text-base font-black">{t("total")}</td><td className="p-4 text-right text-lg font-black text-[#078a82]">{formatCurrency(total)}</td></tr></tfoot></table><footer className="mt-8 border-t border-slate-200 pt-4 text-xs leading-5 text-slate-500"><p>{t("copy.note")}</p><p className="mt-3 font-semibold">{t("copy.contact")}</p></footer></article>, document.body)}
    </div>
  );
}
