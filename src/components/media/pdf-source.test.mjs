import { expect, test } from "bun:test";

import { PDF_CHUNK_BYTES, openPdfSource } from "./pdf-source";

const file = Uint8Array.from({ length: PDF_CHUNK_BYTES * 2 + 10 }, (_, index) => index % 251);
const signal = new AbortController().signal;

function ranged(calls, name = "") {
  return async (url, init) => {
    const [, begin, end] = /bytes=(\d+)-(\d+)/.exec(init.headers.Range).map(Number);
    calls.push(`${name}${url}:${begin}-${end}`);
    const last = Math.min(end, file.length - 1);
    return new Response(file.slice(begin, last + 1), {
      status: 206,
      headers: { "Content-Range": `bytes ${begin}-${last}/${file.length}` },
    });
  };
}

test("a long PDF loads one piece first and the rest on demand", async () => {
  const calls = [];
  const source = await openPdfSource(["/a"], { signal, fetcher: ranged(calls) });
  expect(source.kind).toBe("ranged");
  expect(source.length).toBe(file.length);
  expect(source.first.byteLength).toBe(PDF_CHUNK_BYTES);
  expect(calls).toEqual([`/a:0-${PDF_CHUNK_BYTES - 1}`]);
  expect(await source.read(PDF_CHUNK_BYTES * 2, file.length)).toEqual(file.slice(PDF_CHUNK_BYTES * 2));
});

test("a server without ranges sends the whole file, with progress", async () => {
  const loaded = [];
  const source = await openPdfSource(["/a"], {
    signal,
    fetcher: async () => new Response(file, { headers: { "Content-Length": String(file.length) } }),
    onProgress: (value, total) => loaded.push([value, total]),
  });
  expect(source).toEqual({ kind: "whole", data: file });
  expect(loaded.at(-1)).toEqual([file.length, file.length]);
});

test("an expired link hands over to the next address and stays there", async () => {
  const calls = [];
  const good = ranged(calls);
  let expired = false;
  const source = await openPdfSource(["/signed", "/session"], {
    signal,
    retryDelays: [],
    fetcher: async (url, init) => url === "/signed" && expired ? new Response(null, { status: 403 }) : good(url, init),
  });
  expired = true;
  await source.read(0, 10);
  await source.read(10, 20);
  expect(calls.slice(1)).toEqual(["/session:0-9", "/session:10-19"]);
});

test("a file that cannot be read fails instead of hanging", async () => {
  await expect(openPdfSource(["/a"], {
    signal,
    retryDelays: [0],
    fetcher: async () => new Response(null, { status: 404 }),
  })).rejects.toThrow("PDF_HTTP_404");
});
