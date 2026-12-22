/** Large enough to keep round trips few on a phone, small enough to show page 1 fast. */
export const PDF_CHUNK_BYTES = 512 * 1024;
const RETRY_DELAYS_MS = [300, 1000];

export type PdfSource =
  | { kind: "whole"; data: Uint8Array }
  | { kind: "ranged"; length: number; first: Uint8Array; read: (begin: number, end: number) => Promise<Uint8Array> };

/**
 * Starts reading a PDF. When the server serves byte ranges, only the first
 * piece is loaded and the reader asks for the others as it needs them, so a
 * long catalog shows its first page at once. Otherwise the whole file loads.
 *
 * `urls` are equivalent addresses, tried in order: signed links expire while
 * a catalog is open, and the next address then takes over.
 */
export async function openPdfSource(urls: readonly string[], { signal, onProgress, fetcher = fetch, retryDelays = RETRY_DELAYS_MS }: {
  signal: AbortSignal;
  onProgress?: (loaded: number, total: number) => void;
  fetcher?: (url: string, init: RequestInit) => Promise<Response>;
  retryDelays?: readonly number[];
}): Promise<PdfSource> {
  let preferred = 0;

  async function request(begin: number, end: number) {
    let failure: unknown;
    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      for (let offset = 0; offset < urls.length; offset += 1) {
        const index = (preferred + offset) % urls.length;
        try {
          const response = await fetcher(urls[index], {
            credentials: "same-origin",
            headers: { Range: `bytes=${begin}-${end - 1}` },
            signal,
          });
          if (response.ok) {
            preferred = index;
            return response;
          }
          void response.body?.cancel();
          failure = new Error(`PDF_HTTP_${response.status}`);
        } catch (error) {
          if (signal.aborted) throw error;
          failure = error;
        }
      }
      if (attempt < retryDelays.length) await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
      signal.throwIfAborted();
    }
    throw failure;
  }

  const response = await request(0, PDF_CHUNK_BYTES);
  const total = response.status === 206
    ? Number(/^bytes 0-\d+\/(\d+)$/i.exec(response.headers.get("Content-Range") ?? "")?.[1])
    : 0;
  if (response.status !== 206) {
    const size = Number(response.headers.get("Content-Length")) || 0;
    return { kind: "whole", data: await readAll(response, (loaded) => onProgress?.(loaded, size)) };
  }
  if (!Number.isSafeInteger(total)) throw new Error("PDF_INVALID_RANGE");
  const first = new Uint8Array(await response.arrayBuffer());
  if (first.byteLength >= total) return { kind: "whole", data: first };
  return {
    kind: "ranged",
    length: total,
    first,
    async read(begin, end) {
      const part = await request(begin, end);
      const bytes = new Uint8Array(await part.arrayBuffer());
      if (part.status === 206 && bytes.byteLength === end - begin) return bytes;
      // An address without range support answers with the whole file.
      if (part.status === 200 && bytes.byteLength === total) return bytes.slice(begin, end);
      throw new Error("PDF_INVALID_RANGE");
    },
  };
}

async function readAll(response: Response, onLoaded: (loaded: number) => void) {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onLoaded(loaded);
  }
  const data = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return data;
}
