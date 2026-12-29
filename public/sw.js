/* LumaPOS PWA: cache only public, immutable app assets and the public
   offline shell (/offline: every main tab, rendered without any
   tenant/user data). NEVER persist authenticated HTML/RSC/API.
   The shell reads only the device's own scoped IndexedDB data
   (src/lib/offline/pos-boot-snapshot.ts, Product Catalog). */
const CACHE = "lumapos-static-v18";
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
    // A redirect (to the login page) must fail the install, not become the notice.
    const notice = await fetch(OFFLINE_DOCUMENT, { cache: "no-store" });
    if (!notice.ok || notice.redirected) throw new Error("offline notice unavailable");
    await cache.put(OFFLINE_DOCUMENT, notice);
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

/** The offline screen matching the page the user tried to open.
    Same mapping as src/lib/offline/offline-routes.ts; keep both in sync.
    Pages without an offline version open the shell's default screen. */
const UUID_RE = /^[0-9a-f-]{36}$/i;
const OFFLINE_SCREENS = ["overview", "pos", "inventory", "product", "orders", "order", "customers", "customer", "suppliers", "supplier", "returnDoc", "reports", "serviceJobs", "more"];

function offlineScreenParams(url) {
  const params = new URLSearchParams();
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const query = url.searchParams;
  const detailOrderId = query.get("detailOrderId");
  const detailCustomerId = query.get("detailCustomerId");
  const detailSupplierId = query.get("detailSupplierId");
  const expandedReturn = query.get("expandedReturn");
  const returnDoc = path.match(/^\/returns\/([0-9a-f-]{36})$/i);
  const product = path.match(/^\/products\/([0-9a-f-]{36})$/i);
  const order = path.match(/^\/orders\/([0-9a-f-]{36})$/i);
  const customer = path.match(/^\/customers\/([0-9a-f-]{36})$/i);
  const supplier = path.match(/^\/suppliers\/([0-9a-f-]{36})$/i);
  const set = (screen, id) => {
    params.set("screen", screen);
    if (id) params.set("id", id);
    return params;
  };
  if (order || (detailOrderId && UUID_RE.test(detailOrderId))) return set("order", order ? order[1] : detailOrderId);
  if (customer || (detailCustomerId && UUID_RE.test(detailCustomerId))) return set("customer", customer ? customer[1] : detailCustomerId);
  if (supplier || (detailSupplierId && UUID_RE.test(detailSupplierId))) return set("supplier", supplier ? supplier[1] : detailSupplierId);
  if (product) return set("product", product[1]);
  if (returnDoc || (expandedReturn && UUID_RE.test(expandedReturn))) return set("returnDoc", returnDoc ? returnDoc[1] : expandedReturn);
  if (path === OFFLINE_SHELL) {
    return OFFLINE_SCREENS.includes(query.get("screen")) ? new URLSearchParams(query) : params;
  }
  if (path === "/dashboard" || path === "/") {
    set("overview");
    if (query.get("range")) params.set("range", query.get("range"));
    return params;
  }
  if (path === "/pos") return set("pos");
  if (path === "/reports") {
    set("reports");
    for (const key of ["period", "tab"]) if (query.get(key)) params.set(key, query.get(key));
    return params;
  }
  if (path === "/more") return set("more");
  if (path === "/services/jobs") {
    set("serviceJobs");
    if (query.get("scope") === "week") params.set("scope", "week");
    return params;
  }
  if (path === "/suppliers" || (path === "/partners" && query.get("tab") === "suppliers")) return set("suppliers");
  if (path === "/customers" || path === "/partners") {
    set("customers");
    if (query.get("owing") === "1") params.set("owing", "1");
    return params;
  }
  const documentPath = path.match(/^\/(returns|quotes|bookings)$/);
  if (documentPath || path === "/sales" || path === "/orders" || path === "/invoices") {
    set("orders");
    const tab = documentPath ? documentPath[1] : query.get("tab");
    if (tab === "returns" || tab === "quotes" || tab === "bookings") params.set("tab", tab);
    return params;
  }
  if (path === "/inventory" || path.startsWith("/inventory/") || path === "/products") {
    const tab = query.get("tab");
    if (tab && tab !== "products") return null;
    for (const [key, value] of query) if (key !== "tab" && key !== "screen") params.set(key, value);
    return set("inventory");
  }
  return null;
}

function offlineTarget(url) {
  const params = offlineScreenParams(url);
  const search = params ? params.toString() : "";
  return search ? `${OFFLINE_SHELL}?${search}` : OFFLINE_SHELL;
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
