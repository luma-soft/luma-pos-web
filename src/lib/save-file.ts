import { isInstalledApp } from "@/lib/installed-app";
import { openFileSheet } from "@/lib/print/print-window";

/** File name from a Content-Disposition header, preferring the UTF-8 form. */
export function dispositionFileName(header: string | null): string | null {
  if (!header) return null;
  const encoded = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1];
  if (encoded) {
    try { return decodeURIComponent(encoded.trim()); } catch { /* use the plain form */ }
  }
  return /filename\s*=\s*"([^"]+)"/i.exec(header)?.[1] ?? /filename\s*=\s*([^;"]+)/i.exec(header)?.[1]?.trim() ?? null;
}

/**
 * Saves a file the app created. The Home Screen app gets the system share
 * sheet (Save to Files, Save Image, Zalo…): there, iOS opens a downloaded file
 * over the whole app with no way back.
 */
export function saveFile(blob: Blob, name: string) {
  if (isInstalledApp() && openFileSheet(async () => new File([blob], name, { type: blob.type }))) return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Home Screen app: fetches a download link and hands the file to the share sheet. */
export function shareDownload(href: string, name?: string): boolean {
  return openFileSheet(async () => {
    const response = await fetch(href);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    const fileName = name || dispositionFileName(response.headers.get("content-disposition")) || "luma-pos";
    const blob = await response.blob();
    return new File([blob], fileName, { type: blob.type });
  });
}
