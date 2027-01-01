"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { DrawingContext, RenderOptions } from "bwip-js/generic";
import { useTranslations } from "next-intl";
import { CheckCircle2 } from "lucide-react";
import { RowPreviewModal } from "@/components/data-table";
import { Select } from "@/components/ui/select";
import { buildVietQrImageUrl, buildVietQrPayload } from "@/lib/payments/vietqr";
import { cn, formatCurrency } from "@/lib/utils";

export type TransferAccount = {
  id: string;
  bankCode: string;
  gateway: string | null;
  accountNumber: string;
  accountName: string;
  isDefault: boolean;
  /** The bank reports arrivals on this account, so the screen can show them. */
  autoConfirm: boolean;
  /** It would, but this period's SePay transactions are used up. */
  sepayQuotaReached?: boolean;
};

/**
 * The POS stays open all day, while SePay may be switched off or run out of
 * transactions meanwhile. Each QR asks once which number to show; offline, or
 * until the answer comes, it draws the one the screen was opened with.
 */
function useCurrentAccounts(accounts: TransferAccount[]) {
  const [current, setCurrent] = useState<Map<string, Partial<TransferAccount>>>(new Map());
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/mobile/payments/methods", { cache: "no-store" });
        const result = await response.json() as { ok: boolean; data?: { bankAccounts?: TransferAccount[] } };
        if (!active || !result.ok || !result.data?.bankAccounts) return;
        setCurrent(new Map(result.data.bankAccounts.map(({ id, accountNumber, autoConfirm, sepayQuotaReached }) =>
          [id, { accountNumber, autoConfirm, sepayQuotaReached }])));
      } catch {
        // Keep the numbers the POS was opened with.
      }
    })();
    return () => { active = false; };
  }, []);
  return accounts.map((account) => ({ ...account, ...current.get(account.id) }));
}

type QrEncoder = (payload: string) => string;
let encoder: QrEncoder | null = null;
let encoderLoading: Promise<QrEncoder | null> | null = null;

/** Loads the QR encoder ahead of time so choosing "Chuyển khoản" draws at once. */
export function preloadQrEncoder() {
  encoderLoading ??= import("bwip-js/generic")
    .then(({ qrcode, drawingSVG }) => {
      encoder = (payload) => qrcode(
        // eclevel is a QR option bwip-js accepts but does not type.
        { bcid: "qrcode", text: payload, eclevel: "M", paddingwidth: 2, paddingheight: 2, backgroundcolor: "FFFFFF" } as RenderOptions,
        drawingSVG() as DrawingContext<string>,
      );
      return encoder;
    })
    .catch(() => {
      encoderLoading = null;
      return null;
    });
  return encoderLoading;
}

export function useQrEncoder() {
  const [ready, setReady] = useState<QrEncoder | null>(() => encoder);
  useEffect(() => {
    if (ready) return;
    let active = true;
    void preloadQrEncoder().then((loaded) => { if (active && loaded) setReady(() => loaded); });
    return () => { active = false; };
  }, [ready]);
  return ready;
}

const ARRIVAL_POLL_MS = 3000;
const ARRIVAL_POLL_LIMIT_MS = 15 * 60_000;

/**
 * True once the bank reports this transfer. The cashier can always save the
 * invoice without it, so a failed check is simply silent.
 */
function useTransferArrived(reference: string, amount: number, enabled: boolean) {
  const key = `${reference}:${amount}`;
  const [arrivedKey, setArrivedKey] = useState("");
  const arrived = arrivedKey === key;
  useEffect(() => {
    if (!enabled || !reference || amount <= 0 || arrived) return;
    let active = true;
    const startedAt = Date.now();
    const query = new URLSearchParams({ reference, amount: String(amount) });
    const check = async () => {
      if (Date.now() - startedAt > ARRIVAL_POLL_LIMIT_MS) return window.clearInterval(timer);
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      try {
        const response = await fetch(`/api/payments/sepay/arrivals?${query}`, { cache: "no-store" });
        const result = await response.json() as { ok: boolean; data?: { received?: boolean } };
        if (active && result.ok && result.data?.received) setArrivedKey(key);
      } catch {
        // Nothing to show: the cashier can still confirm the payment.
      }
    };
    const timer = window.setInterval(() => void check(), ARRIVAL_POLL_MS);
    // Back on a QR left open: the money may have come in meanwhile.
    void check();
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [amount, arrived, enabled, key, reference]);
  return arrived;
}

/**
 * The VietQR for a transfer, drawn on the device from the chosen account and
 * the amount. It follows both live, opens no payment session and blocks
 * nothing: customers may also scan the shop's printed QR. Once the bank reports
 * exactly this transfer, `onReceived` saves the invoice without a click.
 */
export function TransferQr({ accounts: openedAccounts, accountId, onAccountChange, amount, reference, canSave, onReceived, offline = false, variant = "desktop" }: {
  accounts: TransferAccount[];
  accountId: string;
  onAccountChange: (accountId: string) => void;
  amount: number;
  reference: string;
  /** The invoice could be saved right now; money that came in earlier waits for it. */
  canSave: boolean;
  onReceived: (reference: string, amount: number) => void;
  /** The server cannot be reached: the sale is kept on the device and marked until the money is seen. */
  offline?: boolean;
  variant?: "desktop" | "mobile";
}) {
  const t = useTranslations("pos.transfer");
  const encode = useQrEncoder();
  const accounts = useCurrentAccounts(openedAccounts);
  const [enlarged, setEnlarged] = useState(false);
  const account = accounts.find((row) => row.id === accountId) ?? null;
  const arrived = useTransferArrived(reference, amount, account?.autoConfirm === true);
  const save = useEffectEvent(() => onReceived(reference, amount));
  useEffect(() => { if (arrived && canSave) save(); }, [arrived, canSave]);
  const mobile = variant === "mobile";
  const sectionRef = useRef<HTMLElement>(null);
  // The methods sit near the bottom of the checkout, so bring the code into view.
  useEffect(() => { sectionRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, []);

  if (!account) {
    return <p className={cn("text-warn", mobile ? "text-[15px]" : "text-xs")}>{t("noAccount")}</p>;
  }

  const input = { bankCode: account.bankCode, accountNumber: account.accountNumber, amount, reference };
  const payload = amount > 0 ? buildVietQrPayload(input) : null;
  const image = !payload ? null
    : encode ? `data:image/svg+xml,${encodeURIComponent(encode(payload))}`
      // Encoder still downloading: the server draws the same code.
      : buildVietQrImageUrl(input);
  const qr = image && (
    // eslint-disable-next-line @next/next/no-img-element -- generated on the device
    <img src={image} alt={t("qrAlt")} className="aspect-square w-full object-contain" />
  );
  const note = amount <= 0 ? t("noAmount") : payload ? null : t("bankWithoutQr");
  const picker = accounts.length > 1 && (
    <Select
      aria-label={t("account")}
      value={account.id}
      onValueChange={onAccountChange}
      options={accounts.map((row) => ({ value: row.id, label: `${row.bankCode} · ${row.accountNumber}`, description: row.accountName }))}
      size={mobile ? undefined : "sm"}
      rootClassName="w-full"
      className="w-full min-w-0"
    />
  );
  const status = arrived ? (
    <p role="status" className={cn("flex items-center gap-1.5 font-semibold", mobile ? "text-[15px] text-ios-green" : "text-xs text-ok")}>
      <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />{t("received")}
    </p>
  ) : offline ? (
    <p role="status" className={mobile ? "text-[13px] text-ios-orange" : "text-[11px] text-warn"}>{t("offlineHint")}</p>
  ) : account.sepayQuotaReached ? (
    <p className={mobile ? "text-[13px] text-ios-orange" : "text-[11px] text-warn"}>{t("sepayQuotaReached")}</p>
  ) : null;

  if (mobile) {
    return (
      <section ref={sectionRef} className="flex flex-col items-center gap-3 rounded-[16px] bg-surface p-3.5 text-center">
        {picker}
        {qr ? <div className="w-full max-w-[240px] overflow-hidden rounded-[12px] bg-white">{qr}</div> : <p className="text-[15px] text-ios-orange">{note}</p>}
        {amount > 0 && <div className="text-[22px] font-bold tabular-nums text-ios-accent">{formatCurrency(amount)}</div>}
        <div className="text-[15px]">
          {account.accountName}
          <div className="text-[13px] text-ios-label-secondary">{account.gateway ?? account.bankCode} · {account.accountNumber}</div>
          <div className="text-[13px] text-ios-label-secondary">{t("content")}: {reference}</div>
        </div>
        {status}
      </section>
    );
  }

  return (
    // The scroll margin keeps the "paid" row under the code in view too.
    <section ref={sectionRef} className="flex scroll-mb-16 items-center gap-3 rounded-lg border border-border bg-surface-2 p-2">
      {qr ? (
        <button
          type="button"
          onClick={() => setEnlarged(true)}
          aria-label={t("enlarge")}
          title={t("enlarge")}
          className="w-28 shrink-0 cursor-zoom-in overflow-hidden rounded-md border border-border bg-white"
        >
          {qr}
        </button>
      ) : <p className="w-28 shrink-0 text-xs text-warn">{note}</p>}
      <div className="min-w-0 flex-1 space-y-1 text-xs">
        {picker || (
          <>
            <p className="truncate font-semibold">{account.gateway ?? account.bankCode} · {account.accountNumber}</p>
            <p className="truncate font-medium">{account.accountName}</p>
          </>
        )}
        <p className="truncate font-mono text-[11px] text-slate-500" title={reference}>{reference}</p>
        {status}
      </div>
      <RowPreviewModal open={enlarged && qr != null} onClose={() => setEnlarged(false)} title={t("title")} size="md">
        <div className="flex flex-col items-center gap-2 p-4 text-center">
          <div className="w-full max-w-[360px]">{qr}</div>
          <div className="text-2xl font-bold tabular-nums text-primary-600">{formatCurrency(amount)}</div>
          <div className="font-semibold">{account.accountName}</div>
          <div className="text-sm text-slate-500">{account.gateway ?? account.bankCode} · {account.accountNumber}</div>
          <div className="font-mono text-xs text-slate-500">{reference}</div>
          {status}
        </div>
      </RowPreviewModal>
    </section>
  );
}
