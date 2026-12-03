"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Camera, Flashlight, FlashlightOff, ScanLine, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePresence } from "@/components/ios-motion";
import { useModalLayer } from "@/components/ui/use-modal-layer";

const subscribeNothing = () => () => {};

/** The same code is accepted again only after this pause (iOS POSScanDuplicateGate). */
const DUPLICATE_COOLDOWN_MS = 1200;

type ScannerControls = { stop: () => void };
type DetectorLike = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type TorchTrack = MediaStreamTrack;
type TorchCapabilities = MediaTrackCapabilities & { torch?: boolean };

/**
 * Camera barcode / QR scanner presented like the iOS POSBarcodeScannerSheet:
 * full-screen camera, round close and torch buttons, a 270×190 aiming frame
 * with a red line, and an "aim the code" hint. `onCode` returns whether the
 * code matched; a match closes the scanner, otherwise "no match" shows and
 * scanning continues. Uses the native BarcodeDetector when the browser has
 * one, otherwise ZXing (Safari on iPhone).
 */
export function BarcodeScannerSheet({
  open,
  onClose,
  onCode,
}: {
  open: boolean;
  onClose: () => void;
  onCode: (code: string) => boolean | Promise<boolean>;
}) {
  const t = useTranslations("scanner");
  const tc = useTranslations("common");
  const { mounted, closing } = usePresence(open, 300);
  // Portals render only after hydration (the scanner can open on first load).
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<TorchTrack | null>(null);
  const onCodeRef = useRef(onCode);
  const onCloseRef = useRef(onClose);
  const [error, setError] = useState<"insecure" | "denied" | "unavailable" | null>(null);
  const [noMatch, setNoMatch] = useState(false);
  const [torch, setTorch] = useState<{ available: boolean; on: boolean }>({ available: false, on: false });
  useModalLayer({ open, onEscape: onClose, elementRef: surfaceRef });

  useEffect(() => {
    onCodeRef.current = onCode;
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let controls: ScannerControls | null = null;
    let busy = false;
    let last = { code: "", at: 0 };
    let noMatchTimer: number | undefined;

    const handle = async (raw: string) => {
      const code = raw.trim();
      const now = performance.now();
      if (!code || busy || cancelled) return;
      if (code === last.code && now - last.at < DUPLICATE_COOLDOWN_MS) return;
      last = { code, at: now };
      busy = true;
      try {
        const matched = await onCodeRef.current(code);
        if (cancelled) return;
        if (matched) {
          onCloseRef.current();
          return;
        }
        setNoMatch(true);
        window.clearTimeout(noMatchTimer);
        noMatchTimer = window.setTimeout(() => setNoMatch(false), 2500);
      } finally {
        busy = false;
      }
    };

    const start = async () => {
      setError(null);
      setNoMatch(false);
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError("insecure");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof DOMException && cause.name === "NotAllowedError" ? "denied" : "unavailable");
        return;
      }
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      const track = stream.getVideoTracks()[0] as TorchTrack | undefined;
      trackRef.current = track ?? null;
      const capabilities = track?.getCapabilities?.() as TorchCapabilities | undefined;
      setTorch({ available: Boolean(capabilities?.torch), on: false });

      const Detector = (window as unknown as { BarcodeDetector?: new () => DetectorLike }).BarcodeDetector;
      if (Detector) {
        const detector = new Detector();
        let timer: number | undefined;
        const tick = async () => {
          if (cancelled) return;
          try {
            const [hit] = await detector.detect(video);
            if (hit?.rawValue) await handle(hit.rawValue);
          } catch {
            // Frame not ready yet.
          }
          timer = window.setTimeout(tick, 120);
        };
        void tick();
        controls = { stop: () => window.clearTimeout(timer) };
        return;
      }
      const { BrowserMultiFormatReader } = await import("@zxing/browser");
      if (cancelled) return;
      const reader = new BrowserMultiFormatReader(undefined, { delayBetweenScanAttempts: 100 });
      controls = await reader.decodeFromVideoElement(video, (result) => {
        if (result) void handle(result.getText());
      });
      if (cancelled) controls.stop();
    };

    void start();
    return () => {
      cancelled = true;
      window.clearTimeout(noMatchTimer);
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
      trackRef.current = null;
    };
  }, [open]);

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track || !torch.available) return;
    const on = !torch.on;
    try {
      await track.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] });
      setTorch({ available: true, on });
    } catch {
      setTorch({ available: false, on: false });
    }
  }

  if (!mounted || !hydrated) return null;
  const roundButton = "grid size-11 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm";
  return createPortal(
    <div
      ref={surfaceRef}
      role="dialog"
      aria-modal="true"
      aria-label={t("title")}
      className={cn(
        "fixed inset-0 z-[140] flex flex-col overflow-hidden bg-black text-white",
        closing ? "ios-sheet-out pointer-events-none" : "ios-sheet-in",
      )}
    >
      <video ref={videoRef} playsInline muted className="absolute inset-0 size-full object-cover" aria-hidden="true" />
      {error ? (
        <div className="relative m-auto flex max-w-sm flex-col items-center gap-4 px-7 text-center">
          {error === "denied" ? <Camera className="size-10 text-ios-accent" aria-hidden="true" /> : <ScanLine className="size-10 text-ios-accent" aria-hidden="true" />}
          <h2 className="text-[20px] font-bold">{t("unavailable")}</h2>
          <p className="text-[17px] leading-[22px] text-white/80">{t(error === "insecure" ? "insecure" : error === "denied" ? "denied" : "failed")}</p>
          <button type="button" onClick={onClose} className="mt-1 h-11 rounded-full bg-white/15 px-6 text-[17px] font-semibold">
            {tc("close")}
          </button>
        </div>
      ) : (
        <div className="relative flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
          <div className="flex items-center justify-between px-5 pt-3">
            <button type="button" onClick={onClose} aria-label={tc("close")} data-button-radius="pill" className={roundButton}>
              <X className="size-5" strokeWidth={2.6} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void toggleTorch()}
              disabled={!torch.available}
              aria-label={t(torch.on ? "torchOff" : "torchOn")}
              aria-pressed={torch.on}
              data-button-radius="pill"
              className={cn(roundButton, !torch.available && "opacity-45")}
            >
              {torch.on ? <Flashlight className="size-5" aria-hidden="true" /> : <FlashlightOff className="size-5" aria-hidden="true" />}
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center">
            <div className="relative h-[190px] w-[270px] rounded-[24px] border-2 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.25)]" aria-hidden="true">
              <div className="absolute inset-x-0 top-1/2 h-px bg-red-500/70" />
            </div>
          </div>
          <div className="flex flex-col items-center gap-2 px-4 pb-[calc(env(safe-area-inset-bottom)+34px)] text-center text-[15px] font-semibold">
            {noMatch && <p role="status">{t("noMatch")}</p>}
            <p>{t("aim")}</p>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
