"use client";

import { type MouseEvent as ReactMouseEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { CreditCard, Loader2, MessageCircle, Split, X, XCircle } from "lucide-react";
import { settleAction } from "@/lib/settle-action";
import { addPayment, cancelOrder } from "@/lib/actions/orders";
import { sendOrderInvoiceZalo } from "@/lib/actions/zalo";
import { unmergeOrder } from "@/lib/actions/order-edit";
import { useConfirmDialog } from "@/components/confirm-dialog-provider";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { transferAccountOption, useTransferAccounts } from "@/components/use-transfer-accounts";
import { formatCurrency, cn } from "@/lib/utils";
import { Routes } from "@/lib/routes";
import { buttonVariants, modalActionSizeClassName } from "@/components/ui/button-variants";
import { useModalLayer } from "@/components/ui/use-modal-layer";

/** Splits a merged invoice back into the invoices it was merged from. */
export function UnmergeOrderButton({ orderId, sourceCodes }: { orderId: string; sourceCodes: string[] }) {
  const t = useTranslations("unmerge");
  const tRoot = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [busy, setBusy] = useState(false);

  async function split() {
    if (busy) return;
    const confirmed = await dialog.confirm({
      title: t("confirmTitle"),
      description: t("confirmMessage", { count: sourceCodes.length, codes: sourceCodes.join(", ") }),
      confirmLabel: t("action"),
      variant: "destructive",
    });
    if (!confirmed) return;
    setBusy(true);
    const result = await settleAction(unmergeOrder(orderId));
    setBusy(false);
    if (!result.ok) {
      await dialog.alert({ description: tRoot.has(result.error) ? tRoot(result.error as never) : t("errors.failed"), variant: "destructive" });
      return;
    }
    router.refresh();
    await dialog.alert({ description: t("done", { codes: result.data.codes.join(", ") }) });
  }

  return (
    <button
      type="button"
      onClick={split}
      disabled={busy}
      className={cn(buttonVariants({ variant: "outline", size: "sm" }), modalActionSizeClassName)}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Split className="h-4 w-4 lg:hidden" aria-hidden="true" />}
      {t("action")}
    </button>
  );
}

export function OrderActions({ orderId, hasCustomer = false, amountPaid = 0, settlement = null }: {
  orderId: string;
  hasCustomer?: boolean;
  amountPaid?: number;
  /** From getOrder: what the cashbook holds for this invoice, and the rest of what was paid. */
  settlement?: { refundable: number; keptAsCredit: number } | null;
}) {
  const t = useTranslations();
  const router = useRouter();
  const dialog = useConfirmDialog();
  const [busy, setBusy] = useState(false);

  /** KiotViet-style: refund the money or keep it as customer credit. */
  async function askSettlement(): Promise<"refund" | "credit" | null> {
    const refundable = settlement?.refundable ?? 0;
    const kept = settlement?.keptAsCredit ?? 0;
    const common = { confirmLabel: t("orders.detail.cancel"), variant: "destructive" as const };
    if (hasCustomer && amountPaid > 0) {
      const value = await dialog.choose({
        ...common,
        description: t("orders.detail.cancelConfirm"),
        choices: [
          {
            value: "refund",
            label: t("orders.detail.cancelRefund"),
            description: kept > 0
              ? t("orders.detail.cancelRefundPartialHint", { refund: formatCurrency(refundable), kept: formatCurrency(kept) })
              : t("orders.detail.cancelRefundHint", { refund: formatCurrency(refundable) }),
          },
          {
            value: "credit",
            label: t("orders.detail.cancelKeepCredit"),
            description: t("orders.detail.cancelKeepCreditHint", { amount: formatCurrency(amountPaid) }),
          },
        ],
      });
      return value === "credit" ? "credit" : value === "refund" ? "refund" : null;
    }
    const ok = await dialog.confirm({
      ...common,
      description: refundable > 0
        ? `${t("orders.detail.cancelConfirm")}\n${t("orders.detail.cancelRefundHint", { refund: formatCurrency(refundable) })}`
        : t("orders.detail.cancelConfirm"),
    });
    return ok ? "refund" : null;
  }

  async function onCancel() {
    if (busy) return;
    const choice = await askSettlement();
    if (!choice) return;
    setBusy(true);
    const res = await settleAction(cancelOrder(orderId, choice));
    setBusy(false);
    if (res.ok) router.refresh();
    else await dialog.alert({ description: t(res.error as never), variant: "destructive" });
  }

  return (
    <button
      onClick={onCancel}
      disabled={busy}
      className={cn("inline-flex min-w-11 items-center gap-2 rounded-lg border border-red-200 px-3 text-sm font-medium text-er hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950/40 disabled:opacity-50 lg:min-w-0", modalActionSizeClassName)}
    >
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <XCircle className="w-4 h-4" />}
      {t("orders.detail.cancel")}
    </button>
  );
}

export function SendOrderZaloButton({ orderId }: { orderId: string }) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function send() {
    if (busy) return;
    setBusy(true);
    setStatus("");
    const url = typeof window === "undefined" ? undefined : `${window.location.origin}${Routes.salesOrder(orderId, "completed")}`;
    const res = await settleAction(sendOrderInvoiceZalo({ orderId, url }));
    setBusy(false);
    setStatus(res.ok ? t("zalo.sent") : t(res.error as never));
  }

  return (
    <div className="inline-flex items-center gap-2">
      <button
        onClick={send}
        disabled={busy}
        className={cn("inline-flex min-w-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-2 disabled:opacity-50 lg:min-w-0", modalActionSizeClassName)}
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
        {t("zalo.send")}
      </button>
      {status && <span className="text-xs text-slate-500">{status}</span>}
    </div>
  );
}

export function PaymentForm({ orderId, remaining, submitPayment }: {
  orderId: string;
  remaining: number;
  /** Replaces the server call, e.g. the offline shell queues the payment on the device. */
  submitPayment?: (input: Parameters<typeof addPayment>[0]) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const t = useTranslations();
  const router = useRouter();
  const [amount, setAmount] = useState(remaining);
  const [method, setMethod] = useState<"cash" | "bank_transfer" | "card">("cash");
  const [chosenAccountId, setBankAccountId] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  // One id per opened form: sending again after a lost response cannot record the money twice.
  const [clientRequestId, setClientRequestId] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const layer = useModalLayer({ open, onEscape: () => setOpen(false), elementRef: dialogRef });

  // The money must land in a known account, as when selling at the counter.
  const isTransfer = method === "bank_transfer";
  const { accounts, failed: accountsFailed } = useTransferAccounts(open && isTransfer);
  const bankAccountId = (accounts?.find((account) => account.id === chosenAccountId) ?? accounts?.find((account) => account.isDefault) ?? accounts?.[0])?.id;
  // Without a connection the list cannot load; the payment is then queued without an account.
  const awaitingAccounts = isTransfer && !accounts && !accountsFailed;

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    dialog?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Tab" || !dialog || !layer.isTop()) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((element) => element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
      } else if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      previousFocus?.focus({ preventScroll: true });
    };
  }, [layer, open]);

  async function submit() {
    if (amount <= 0 || amount > remaining || busy || awaitingAccounts) return;
    setBusy(true);
    setError("");
    const res = await settleAction((submitPayment ?? addPayment)({
      orderId,
      amount,
      method,
      ...(isTransfer && bankAccountId ? { bankAccountId } : {}),
      reference: reference || undefined,
      note: note || undefined,
      clientRequestId,
    }));
    setBusy(false);
    if (res.ok) {
      setReference("");
      setNote("");
      setOpen(false);
      if (!submitPayment) router.refresh();
    } else {
      setError(t(res.error as never));
    }
  }

  function onBackdropMouseDown(event: ReactMouseEvent<HTMLDivElement>) {
    event.stopPropagation();
    if (event.target === event.currentTarget) setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError("");
          setAmount(remaining);
          setClientRequestId(`web-invoice-${crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`);
          setOpen(true);
        }}
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), modalActionSizeClassName, "bg-white dark:bg-surface")}
      >
        <CreditCard className="h-4 w-4" />
        {t("orders.detail.paymentAction")}
      </button>
      {/* Portal: the trigger can sit inside the phone "…" menu, whose row styles
          (.ios-menu-rows) would otherwise restyle the dialog's own buttons. */}
      {open && createPortal(
        <div
          className="fixed inset-0 z-[120] flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-5"
          onMouseDown={onBackdropMouseDown}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-payment-title"
            tabIndex={-1}
            className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-2xl outline-none sm:rounded-2xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-soft px-4 py-3 sm:px-5">
              <h2 id="order-payment-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t("orders.detail.addPayment")}
              </h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("common.close")}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-surface-2 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
                <span className="text-sm text-slate-500">{t("orders.detail.remaining")}</span>
                <strong className="text-base tabular-nums text-slate-900 dark:text-slate-100">{formatCurrency(remaining)}</strong>
              </div>

              <label className="block space-y-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                {t("orders.detail.amount")}
                <MoneyInput
                  min={0}
                  max={remaining}
                  value={amount}
                  suffix="đ"
                  onChange={(value) => setAmount(value ?? 0)}
                  className="h-12 rounded-xl border border-border bg-surface px-3 text-right text-lg font-semibold tabular-nums outline-none focus:border-primary-600"
                />
              </label>

              <div>
                <div className="mb-2 text-sm font-medium text-slate-600 dark:text-slate-300">{t("orders.detail.paymentMethod")}</div>
                <div role="group" aria-label={t("orders.detail.paymentMethod")} className="grid grid-cols-3 gap-2">
                  {(["cash", "bank_transfer", "card"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={method === option}
                      onClick={() => setMethod(option)}
                      className={cn(
                        "min-h-11 rounded-xl border px-3 text-sm font-semibold transition",
                        method === option
                          ? "border-primary-600 bg-primary-600 text-white"
                          : "border-border bg-surface text-slate-600 hover:bg-surface-2 dark:text-slate-300",
                      )}
                    >
                      {t(`pos.payMethods.${option}` as never)}
                    </button>
                  ))}
                </div>
              </div>

              {isTransfer && (
                <div className="space-y-1.5">
                  <label htmlFor="order-payment-account" className="block text-sm font-medium text-slate-600 dark:text-slate-300">{t("pos.transfer.account")}</label>
                  {accounts && accounts.length > 0 ? (
                    <Select
                      id="order-payment-account"
                      aria-label={t("pos.transfer.account")}
                      value={bankAccountId}
                      onValueChange={setBankAccountId}
                      options={accounts.map(transferAccountOption)}
                      rootClassName="w-full"
                      className="w-full"
                    />
                  ) : (
                    <p className="text-sm text-slate-500">
                      {awaitingAccounts ? t("common.loading") : accounts ? t("orders.detail.noTransferAccount") : t("orders.detail.transferAccountsFailed")}
                    </p>
                  )}
                </div>
              )}

              <label className="block space-y-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                {t("orders.detail.referenceLabel")}
                <input
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder={t("orders.detail.referencePlaceholder")}
                  className="min-h-11 w-full rounded-xl border border-border bg-surface px-3 text-sm font-normal text-slate-900 outline-none focus:border-primary-600 dark:text-slate-100"
                />
              </label>
              <label className="block space-y-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
                {t("orders.detail.noteLabel")}
                <textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder={t("orders.detail.notePlaceholder")}
                  rows={3}
                  className="min-h-20 w-full resize-y rounded-xl border border-border bg-surface px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-primary-600 dark:text-slate-100"
                />
              </label>
              {error && <p role="alert" className="text-sm text-er">{error}</p>}
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-border-soft px-4 py-3 pb-[calc(.75rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-4">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={busy}
                className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold text-slate-600 transition hover:bg-surface-2 disabled:opacity-50 dark:text-slate-300"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={busy || amount <= 0 || amount > remaining || awaitingAccounts}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 text-sm font-semibold text-white transition hover:bg-primary-700 disabled:opacity-50"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {t("orders.detail.receive")} {formatCurrency(amount)}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
