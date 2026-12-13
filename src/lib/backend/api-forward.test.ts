import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { backendOrigin, forwardApiRequest } from "./api-forward";

test("backendOrigin follows the next.config defaults", () => {
  assert.equal(backendOrigin({}), "http://127.0.0.1:3001");
  assert.equal(backendOrigin({ LUMAPOS_BACKEND_PORT: "3201" }), "http://127.0.0.1:3201");
  assert.equal(backendOrigin({ LUMAPOS_BACKEND_URL: "http://10.0.0.2:9000/" }), "http://10.0.0.2:9000");
});

test("forwardApiRequest streams a multipart upload body to the backend", async () => {
  const bytes = new Uint8Array(4 * 1024 * 1024).fill(7);
  const form = new FormData();
  form.set("file", new File([bytes], "IMG_8507.jpeg", { type: "image/jpeg" }));
  form.set("phase", "after_installation");
  const request = new NextRequest("https://pos.example.test/api/mobile/services/projects/p1/attachments?x=1", {
    method: "POST",
    body: form,
    headers: {
      cookie: "session=abc",
      "accept-encoding": "gzip",
      "x-forwarded-proto": "https",
    },
  });
  let seen: { url: string; init: RequestInit; received: number } | null = null;
  const fetcher = (async (url: string, init: RequestInit) => {
    const received = (await new Response(init.body).arrayBuffer()).byteLength;
    seen = { url, init, received };
    return new Response(JSON.stringify({ ok: true }), {
      status: 201,
      headers: { "content-type": "application/json", "set-cookie": "a=1", "content-encoding": "gzip" },
    });
  }) as unknown as typeof fetch;

  const response = await forwardApiRequest(request, fetcher);

  assert.ok(seen);
  const { url, init, received } = seen as { url: string; init: RequestInit; received: number };
  assert.equal(url, "http://127.0.0.1:3001/api/mobile/services/projects/p1/attachments?x=1");
  assert.equal(init.method, "POST");
  assert.equal(init.redirect, "manual");
  assert.ok(received > bytes.byteLength);
  const headers = init.headers as Headers;
  assert.equal(headers.get("cookie"), "session=abc");
  assert.equal(headers.get("accept-encoding"), null);
  assert.equal(headers.get("host"), null);
  assert.equal(headers.get("x-forwarded-proto"), "https");
  assert.equal(headers.get("x-forwarded-host"), "pos.example.test");
  assert.match(headers.get("content-type") ?? "", /^multipart\/form-data; boundary=/);
  assert.equal(response.status, 201);
  assert.equal(response.headers.get("set-cookie"), "a=1");
  assert.equal(response.headers.get("content-encoding"), null);
  assert.deepEqual(await response.json(), { ok: true });
});

test("forwardApiRequest sends no body for GET and keeps redirects", async () => {
  const request = new NextRequest("https://pos.example.test/api/mobile/media/m1/preview");
  let body: unknown = "unset";
  const fetcher = (async (_url: string, init: RequestInit) => {
    body = init.body;
    return new Response(null, { status: 307, headers: { location: "https://cdn.example.test/m1" } });
  }) as unknown as typeof fetch;

  const response = await forwardApiRequest(request, fetcher);

  assert.equal(body, undefined);
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("location"), "https://cdn.example.test/m1");
});

test("forwardApiRequest answers 502 when the backend is unreachable", async () => {
  const request = new NextRequest("https://pos.example.test/api/health/ready");
  const fetcher = (async () => {
    throw new TypeError("fetch failed");
  }) as unknown as typeof fetch;
  const originalError = console.error;
  console.error = () => undefined;
  try {
    const response = await forwardApiRequest(request, fetcher);
    assert.equal(response.status, 502);
  } finally {
    console.error = originalError;
  }
});
