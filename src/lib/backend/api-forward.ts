import type { NextRequest } from "next/server";

/**
 * Forwards an `/api/*` request to the backend service with `fetch`.
 *
 * The self-hosted runtime runs the standalone web server under Bun, where the
 * external-rewrite proxy in next.config stalls on request bodies larger than
 * about 2.5 MB: project photos from phones never reached the backend and the
 * upload hung. Streaming the body through `fetch` does not have that problem.
 * The next.config rewrite stays for paths the proxy matcher skips.
 */

// Hop-by-hop headers (RFC 9110 §7.6.1) and headers fetch must compute itself.
const DROPPED_REQUEST_HEADERS = [
  "connection",
  "keep-alive",
  "proxy-connection",
  "transfer-encoding",
  "upgrade",
  "te",
  "trailer",
  "host",
  "content-length",
  // fetch would transparently decode a compressed reply while keeping its
  // Content-Encoding header; ask the backend for an identity body instead.
  "accept-encoding",
];

const DROPPED_RESPONSE_HEADERS = [
  "connection",
  "keep-alive",
  "transfer-encoding",
  "content-encoding",
  "content-length",
];

export function backendOrigin(env: Readonly<Record<string, string | undefined>> = process.env) {
  return (env.LUMAPOS_BACKEND_URL?.trim()
    || `http://127.0.0.1:${env.LUMAPOS_BACKEND_PORT?.trim() || "3001"}`).replace(/\/+$/, "");
}

export function backendApiUrl(request: Pick<NextRequest, "nextUrl">, origin = backendOrigin()) {
  return `${origin}${request.nextUrl.pathname}${request.nextUrl.search}`;
}

export function forwardedRequestHeaders(request: Pick<NextRequest, "headers" | "nextUrl">) {
  const headers = new Headers(request.headers);
  for (const name of DROPPED_REQUEST_HEADERS) headers.delete(name);
  const host = request.headers.get("host") ?? request.nextUrl.host;
  if (!headers.has("x-forwarded-host")) headers.set("x-forwarded-host", host);
  if (!headers.has("x-forwarded-proto")) {
    headers.set("x-forwarded-proto", request.nextUrl.protocol.replace(/:$/, ""));
  }
  if (!headers.has("x-forwarded-port") && request.nextUrl.port) {
    headers.set("x-forwarded-port", request.nextUrl.port);
  }
  return headers;
}

export function forwardedResponseHeaders(upstream: Headers) {
  const headers = new Headers(upstream);
  for (const name of DROPPED_RESPONSE_HEADERS) headers.delete(name);
  return headers;
}

export async function forwardApiRequest(
  request: NextRequest,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD" && request.body !== null;
  try {
    const upstream = await fetcher(backendApiUrl(request), {
      method,
      headers: forwardedRequestHeaders(request),
      body: hasBody ? request.body : undefined,
      redirect: "manual",
      signal: request.signal,
      // A body request never shares its backend connection. When the backend
      // answers early (401/403/413) without reading an upload, the unread
      // bytes would otherwise poison the next request reusing that socket.
      ...(hasBody ? { duplex: "half", keepalive: false } : {}),
    } as RequestInit);
    return new Response(method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: forwardedResponseHeaders(upstream.headers),
    });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    console.error("Failed to forward API request", request.nextUrl.pathname, error);
    return Response.json(
      { ok: false, error: "errors.serverError" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
