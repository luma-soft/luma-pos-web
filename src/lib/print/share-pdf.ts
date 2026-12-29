import { createPrintPdf } from "./print-pdf";

const LOAD_TIMEOUT_MS = 30_000;

/** Loads a print page in a hidden frame and turns its document into a PDF. */
export async function createPrintPagePdf(href: string, name: string): Promise<File> {
  const url = new URL(href, window.location.origin);
  url.searchParams.set("embedded", "1");
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.className = "fixed h-px w-px opacity-0 pointer-events-none";
  let stopWaiting = () => {};
  try {
    // AutoPrint posts this once the document and its pictures are there.
    await new Promise<void>((resolve, reject) => {
      const onMessage = (event: MessageEvent) => {
        if (event.origin === window.location.origin && event.source === frame.contentWindow && event.data?.type === "luma-print-ready") resolve();
      };
      const timeout = window.setTimeout(() => reject(new Error("PRINT_PAGE_TIMEOUT")), LOAD_TIMEOUT_MS);
      stopWaiting = () => {
        window.clearTimeout(timeout);
        window.removeEventListener("message", onMessage);
      };
      window.addEventListener("message", onMessage);
      frame.src = url.toString();
      document.body.appendChild(frame);
    });
    return await createPrintPdf(frame.contentDocument!, name);
  } finally {
    stopWaiting();
    frame.remove();
  }
}
