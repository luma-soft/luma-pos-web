"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Copy, Download } from "lucide-react";
import { MobileFullScreenModal } from "@/components/mobile-full-screen-modal";
import { DebtBalanceSummary, PartnerDebtDialog } from "@/components/partners/partner-debt-dialog";
import { DebtSheetAmount, DebtSheetBalance, DebtSheetNote, DebtSheetSection } from "@/components/partners/partner-debt-sheet";
import { useQrEncoder, type TransferAccount } from "@/components/pos/transfer-qr";
import { usePhoneLayout } from "@/components/use-phone-layout";
import { MoneyInput } from "@/components/ui/money-input";
import { Select } from "@/components/ui/select";
import { buildVietQrPayload } from "@/lib/payments/vietqr";
import { cn, formatCurrency } from "@/lib/utils";

/** GET /api/mobile/customers/:id/debt-qr */
type DebtQr = {
  reference: string;
  openedAt: string;
  customer: { name: string; code: string };
  currentDebt: number;
  bankAccounts: TransferAccount[];
};
type Received = { amount: number; recorded: boolean; exceedsDebt: boolean };
type Arrival = { currentDebt: number; received: Received | null };

const TITLE = "QR thu nợ";
const POLL_MS = 4000;

async function getDebtQr<T>(customerId: string, since?: string): Promise<T> {
  const query = since ? `?since=${encodeURIComponent(since)}` : "";
  const response = await fetch(`/api/mobile/customers/${encodeURIComponent(customerId)}/debt-qr${query}`, { cache: "no-store" });
  const result = await response.json() as { ok: boolean; data?: T };
  if (!response.ok || !result.ok || !result.data) throw new Error("DEBT_QR_UNAVAILABLE");
  return result.data;
}

/** The money sent with the QR on screen, once the bank reports it. */
function useDebtReceived(customerId: string, since: string | null, onReceived: () => void) {
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const received = arrival !== null;
  const notify = useEffectEvent(onReceived);
  useEffect(() => {
    if (!since || received) return;
    let active = true;
    const timer = window.setInterval(async () => {
      if (document.visibilityState === "hidden" || !navigator.onLine) return;
      try {
        const result = await getDebtQr<Arrival>(customerId, since);
        if (!active || !result.received) return;
        setArrival(result);
        notify();
      } catch {
        // Checked again on the next tick.
      }
    }, POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [customerId, received, since]);
  return arrival;
}

/** The code with who, where and how much under it, so the picture alone is enough in a chat. */
async function drawQrPicture(svg: string, lines: Array<{ text: string; strong?: boolean }>): Promise<Blob> {
  const image = new Image();
  // Firefox draws an SVG only when it has a size of its own.
  image.src = `data:image/svg+xml,${encodeURIComponent(svg.replace("<svg ", '<svg width="640" height="640" '))}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 720 + lines.length * 46 + 24;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("NO_CANVAS");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = false;
  context.drawImage(image, 40, 40, 640, 640);
  context.fillStyle = "#111";
  context.textAlign = "center";
  lines.forEach((line, index) => {
    context.font = `${line.strong ? "700 36px" : "400 28px"} system-ui, sans-serif`;
    context.fillText(line.text, 360, 730 + index * 46, 660);
  });
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("NO_IMAGE")), "image/png"));
}

function savePicture(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * "QR thu nợ": one code for everything the customer owes, or any part of it.
 * The server writes the receipt when the money arrives; this screen only shows it.
 */
export function CustomerDebtQrDialog({ customerId, currentDebt, onClose }: { customerId: string; currentDebt: number; onClose: () => void }) {
  const router = useRouter();
  const phone = usePhoneLayout();
  const encode = useQrEncoder();
  const [qr, setQr] = useState<DebtQr | null>(null);
  const [error, setError] = useState("");
  const [amount, setAmount] = useState(currentDebt);
  const [accountId, setAccountId] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    getDebtQr<DebtQr>(customerId).then((data) => {
      if (!active) return;
      setQr(data);
      setAmount(data.currentDebt);
      setAccountId((data.bankAccounts.find((row) => row.isDefault) ?? data.bankAccounts[0])?.id ?? "");
    }).catch(() => { if (active) setError("Không tải được thông tin thu nợ. Đóng lại rồi thử lần nữa."); });
    return () => { active = false; };
  }, [customerId]);

  const account = qr?.bankAccounts.find((row) => row.id === accountId) ?? null;
  const arrival = useDebtReceived(customerId, account?.autoConfirm ? qr!.openedAt : null, () => router.refresh());
  const received = arrival?.received ?? null;
  const debt = arrival?.currentDebt ?? qr?.currentDebt ?? currentDebt;
  // A paid code goes away, so nobody scans it twice.
  const payload = qr && account && !received && amount > 0 && amount <= debt
    ? buildVietQrPayload({ bankCode: account.bankCode, accountNumber: account.accountNumber, amount, reference: qr.reference })
    : null;
  const svg = payload && encode ? encode(payload) : null;
  const bank = account ? `${account.gateway ?? account.bankCode} · ${account.accountNumber}` : "";
  const fileName = `QR-thu-no-${qr?.customer.code ?? ""}.png`;
  const picture = () => drawQrPicture(svg!, [
    { text: formatCurrency(amount), strong: true },
    { text: account!.accountName, strong: true },
    { text: bank },
    { text: `Nội dung: ${qr!.reference}` },
  ]);
  const fail = () => setError("Không tạo được ảnh QR trên thiết bị này.");

  async function download() {
    try {
      savePicture(await picture(), fileName);
    } catch {
      fail();
    }
  }
  async function copy() {
    try {
      // Safari only accepts the promise itself, made inside the click.
      await navigator.clipboard.write([new ClipboardItem({ "image/png": picture() })]);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Trình duyệt không cho sao chép ảnh. Hãy dùng Tải QR.");
    }
  }
  async function share() {
    try {
      const file = new File([await picture()], fileName, { type: "image/png" });
      if (!navigator.canShare?.({ files: [file] })) return savePicture(file, fileName);
      await navigator.share({ files: [file] });
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === "AbortError")) fail();
    }
  }

  const problem = error
    || (qr && !account ? "Chưa có tài khoản đang hoạt động. Hãy thêm tài khoản trong Cài đặt → Thanh toán." : "")
    || (account && !buildVietQrPayload({ bankCode: account.bankCode, accountNumber: account.accountNumber }) ? "Ngân hàng này chưa hỗ trợ VietQR. Hãy chọn tài khoản khác." : "");
  const accountPicker = qr && qr.bankAccounts.length > 1 && (
    <Select
      aria-label="Tài khoản nhận"
      value={accountId}
      onValueChange={setAccountId}
      options={qr.bankAccounts.map((row) => ({ value: row.id, label: `${row.bankCode} · ${row.accountNumber}`, description: row.accountName }))}
      rootClassName="w-full"
    />
  );
  const amountHelp = `Tối đa ${formatCurrency(debt)}. Hóa đơn cũ nhất được trừ trước.`;
  const code = svg && account && qr && (
    <div className="flex flex-col items-center gap-1 text-center">
      <div className={cn("w-full overflow-hidden rounded-xl bg-white", phone ? "max-w-[240px]" : "max-w-[220px] border border-border")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- generated on the device */}
        <img src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt={TITLE} className="aspect-square w-full object-contain" />
      </div>
      <strong className={cn("tabular-nums", phone ? "text-[22px] text-ios-accent" : "text-xl text-primary-600")}>{formatCurrency(amount)}</strong>
      <span className={phone ? "text-[15px]" : "text-sm font-medium"}>{account.accountName}</span>
      <span className={phone ? "text-[13px] text-ios-label-secondary" : "text-xs text-slate-500"}>{bank}</span>
      <span className={phone ? "text-[13px] text-ios-label-secondary" : "text-xs text-slate-500"}>Nội dung: {qr.reference}</span>
    </div>
  );
  const good = received?.recorded === true;
  const statusText = received
    ? good ? `Đã nhận ${formatCurrency(received.amount)}. Đã lập phiếu thu và trừ công nợ.`
      : received.exceedsDebt ? `Đã nhận ${formatCurrency(received.amount)}, nhiều hơn số khách đang nợ nên chưa trừ. Quản lý kiểm tra rồi bấm Thanh toán để ghi.`
        : `Đã nhận ${formatCurrency(received.amount)} nhưng chưa ghi sổ. Bấm Thanh toán để lập phiếu thu.`
    : !account ? ""
      : account.autoConfirm ? "Tiền về sẽ tự lập phiếu thu và trừ công nợ."
        : account.sepayQuotaReached ? "SePay đã hết lượt kỳ này. Thấy tiền về thì bấm Thanh toán để lập phiếu thu."
          : "Thấy tiền về thì bấm Thanh toán để lập phiếu thu.";
  const status = statusText && (
    <p role="status" className={cn(
      "flex items-start justify-center gap-1.5 text-center",
      phone ? "text-[13px] leading-[18px]" : received ? "text-sm" : "text-xs",
      !received && (phone ? "text-ios-label-secondary" : "text-slate-500"),
      received && "font-semibold",
      received && (good ? (phone ? "text-ios-green" : "text-ok") : (phone ? "text-ios-orange" : "text-warn")),
    )}>
      {good && <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />}{statusText}
    </p>
  );

  if (phone) {
    return (
      <MobileFullScreenModal title={TITLE} closeLabel="Đóng" action={{ label: "Chia sẻ", disabled: !svg, onSelect: () => void share() }} onClose={onClose}>
        <DebtSheetSection title="Số tiền cần thu">
          <DebtSheetBalance value={debt} />
          {!received && <>
            <DebtSheetAmount label="Số tiền trên QR" value={amount} max={debt} onChange={(value) => setAmount(value ?? 0)} helper={amountHelp} />
            {accountPicker}
          </>}
          {problem && <DebtSheetNote tone="error">{problem}</DebtSheetNote>}
        </DebtSheetSection>
        {(code || status) && <DebtSheetSection title={received ? "Tiền đã về" : "Mã QR"}>{code}{status}</DebtSheetSection>}
      </MobileFullScreenModal>
    );
  }
  const action = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-50";
  return (
    <PartnerDebtDialog title={TITLE} onClose={onClose} footer={!received && (
      <div className="grid grid-cols-2 gap-3 border-t border-border-soft pt-4">
        <button type="button" disabled={!svg} onClick={() => void copy()} className={action}><Copy className="size-4" aria-hidden="true" />{copied ? "Đã sao chép" : "Sao chép QR"}</button>
        <button type="button" disabled={!svg} onClick={() => void download()} className={action}><Download className="size-4" aria-hidden="true" />Tải QR</button>
      </div>
    )}>
      <div className="space-y-4">
        <DebtBalanceSummary value={debt} />
        {!received && <>
          <label className="block text-sm font-medium">Số tiền trên QR
            <MoneyInput value={amount} min={0} max={debt} onChange={(value) => setAmount(value ?? 0)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-right" />
            <span className="mt-1 block text-xs font-normal text-slate-500">{amountHelp}</span>
          </label>
          {accountPicker}
        </>}
        {problem && <p className="text-sm text-er">{problem}</p>}
        {code}
        {status}
      </div>
    </PartnerDebtDialog>
  );
}
