/* LumaPOS PWA: cache only public, immutable app assets and the public
   offline shell (/offline: Sales + Inventory, rendered without any
   tenant/user data). NEVER persist authenticated HTML/RSC/API.
   The shell reads only the device's own scoped IndexedDB data
   (src/lib/offline/pos-boot-snapshot.ts, Product Catalog). */
const CACHE = "lumapos-static-v11";
const SHELL_CACHE = "lumapos-offline-shell-v2";
const APP_SHELL = ["/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-180.png"];
const OFFLINE_DOCUMENT = "/offline.html";
const OFFLINE_SHELL = "/offline";
// Script/link tags use "/_next/static/...", the RSC payload "static/chunks/...".
// Route-group chunk paths contain parentheses, e.g. static/chunks/app/(app)/...
const STATIC_ASSET_RE = /(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'`\\\s<>?#]+/g;
const CSS_URL_RE = /url\(\s*["']?([^)"']+)["']?\s*\)/g;
const assetUrl = (match) => (match.startsWith("/_next/") ? match : `/_next/${match}`);

/** Only real static files may be stored: never an HTML page (it can be personalized). */
function isCacheableAsset(response) {
  return response.ok && !response.redirected && !(response.headers.get("content-type") || "").includes("text/html");
}

async function cacheAsset(cache, url) {
  if (await cache.match(url)) return;
  try {
    const response = await fetch(url);
    if (isCacheableAsset(response)) await cache.put(url, response);
  } catch { /* keep warming the rest */ }
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Required: a generic offline fallback with NO tenant/user/order data.
    await cache.add(OFFLINE_DOCUMENT);
    await Promise.all(APP_SHELL.map((url) => cache.add(url).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names.filter((name) => name.startsWith("lumapos-") && name !== CACHE && name !== SHELL_CACHE)
        .map((name) => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

/** Cache the shell's HTML plus every static asset it (and its CSS) references. */
async function warmOfflineShell() {
  const response = await fetch(OFFLINE_SHELL, { credentials: "same-origin", cache: "no-store" });
  const type = response.headers.get("content-type") || "";
  // A login redirect or error page must never become the offline shell.
  if (!response.ok || response.redirected || !type.includes("text/html")) return;
  const html = await response.clone().text();
  const cache = await caches.open(CACHE);
  const assets = new Set((html.match(STATIC_ASSET_RE) || []).map(assetUrl));
  for (const css of [...assets].filter((url) => url.endsWith(".css"))) {
    try {
      const cssResponse = await fetch(css);
      if (!isCacheableAsset(cssResponse)) continue;
      await cache.put(css, cssResponse.clone());
      for (const [, ref] of (await cssResponse.text()).matchAll(CSS_URL_RE)) {
        if (ref.includes("/_next/static/")) assets.add(new URL(ref, self.location.origin + css).pathname);
      }
    } catch { /* keep warming the rest */ }
  }
  await Promise.all([...assets].map((url) => cacheAsset(cache, url)));
  const shell = await caches.open(SHELL_CACHE);
  await shell.put(OFFLINE_SHELL, response);
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "warm-offline-shell") {
    event.waitUntil(warmOfflineShell().catch(() => {}));
  }
});

async function cachedShell() {
  const shell = await caches.open(SHELL_CACHE);
  return shell.match(OFFLINE_SHELL);
}

/** The offline screen matching the page the user tried to open. */
const UUID_RE = /^[0-9a-f-]{36}$/i;

function offlineTarget(url) {
  const params = new URLSearchParams();
  const path = url.pathname;
  const product = path.match(/^\/products\/([0-9a-f-]{36})\/?$/i);
  const order = path.match(/^\/orders\/([0-9a-f-]{36})\/?$/i);
  const customer = path.match(/^\/customers\/([0-9a-f-]{36})\/?$/i);
  const detailOrderId = url.searchParams.get("detailOrderId");
  const detailCustomerId = url.searchParams.get("detailCustomerId");
  if (order || (path === "/sales" && detailOrderId && UUID_RE.test(detailOrderId))) {
    params.set("screen", "order");
    params.set("id", order ? order[1] : detailOrderId);
  } else if (customer || (path === "/partners" && detailCustomerId && UUID_RE.test(detailCustomerId))) {
    params.set("screen", "customer");
    params.set("id", customer ? customer[1] : detailCustomerId);
  } else if (path === "/sales" || path === "/orders") {
    params.set("screen", "orders");
  } else if (path === "/customers" || (path === "/partners" && (url.searchParams.get("tab") ?? "customers") === "customers")) {
    params.set("screen", "customers");
  } else if (product) {
    params.set("screen", "product");
    params.set("id", product[1]);
  } else if (url.pathname === "/inventory" || url.pathname.startsWith("/inventory/") || url.pathname === "/products") {
    // Keep list filters (q, category, stock, sort, ...): the screen reads them.
    for (const [key, value] of url.searchParams) if (key !== "tab" && key !== "screen") params.set(key, value);
    params.set("screen", "inventory");
  } else {
    params.set("screen", "pos");
  }
  return `${OFFLINE_SHELL}?${params.toString()}`;
}

/** Server unreachable: open the offline shell (same URL for reloads), else the notice page. */
async function offlineNavigation(url) {
  const shell = await cachedShell();
  if (shell) {
    if (url.pathname === OFFLINE_SHELL) return shell;
    return Response.redirect(offlineTarget(url), 302);
  }
  return (await caches.match(OFFLINE_DOCUMENT)) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || /^\/icon(?:-|\.)/.test(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const response = await fetch(req);
      if (isCacheableAsset(response)) {
        const copy = response.clone();
        const cache = await caches.open(CACHE);
        await cache.put(req, copy);
      }
      return response;
    })());
    return;
  }

  // Network-first navigations; never cache personalized HTML from any route.
  // No network, or a gateway/server error (store Mac off, tunnel down): open
  // the public offline shell, which reads only this device's own data.
  if (req.mode === "navigate" && !url.pathname.startsWith("/api/")) {
    event.respondWith((async () => {
      try {
        const response = await fetch(req);
        if (response.status >= 500) {
          const fallback = await cachedShell();
          if (fallback) return url.pathname === OFFLINE_SHELL ? fallback : Response.redirect(offlineTarget(url), 302);
        }
        return response;
      } catch {
        return offlineNavigation(url);
      }
    })());
  }
  // All RSC, API and data requests pass through directly without CacheStorage.
});
