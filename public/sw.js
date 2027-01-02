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
/** Which assets the saved shell needs; stored next to it, never requested. */
const SHELL_ASSETS = "/offline-shell-assets.json";
/** A server that has not answered by then counts as unreachable. */
const NAVIGATION_TIMEOUT_MS = 10_000;
// Script/link tags use "/_next/static/...", the RSC payload "static/chunks/...".
// Route-group chunk paths contain parentheses, e.g. static/chunks/app/(app)/...
const STATIC_ASSET_RE = /(?:\/_next\/)?static\/(?:chunks|css|media)\/[^"'`\\\s<>?#]+/g;
const CSS_URL_RE = /url\(\s*["']?([^)"']+)["']?\s*\)/g;
const assetUrl = (match) => (match.startsWith("/_next/") ? match : `/_next/${match}`);

/** Only real static files may be stored: never an HTML page (it can be personalized). */
function isCacheableAsset(response) {
  return response.ok && !response.redirected && !(response.headers.get("content-type") || "").includes("text/html");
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
    // The page request starts while this worker is still starting up.
    await self.registration.navigationPreload?.enable().catch(() => {});
    await self.clients.claim();
  })());
});

/** Static files a script or stylesheet loads later (dynamic imports, fonts). */
function assetReferences(url, text) {
  if (url.endsWith(".js")) return (text.match(STATIC_ASSET_RE) || []).map(assetUrl);
  if (!url.endsWith(".css")) return [];
  return [...text.matchAll(CSS_URL_RE)]
    .filter(([, ref]) => !ref.startsWith("data:"))
    .map(([, ref]) => new URL(ref, self.location.origin + url).pathname)
    .filter((path) => path.startsWith("/_next/static/"));
}

/**
 * Cache `urls` and everything they load; throws when a file cannot be fetched.
 * Only a path found inside a script may turn out not to exist (plain text that
 * looks like one); it is left out.
 */
async function cacheAssetTree(cache, urls) {
  const required = new Set(urls);
  const seen = new Set(urls);
  let level = [...seen];
  while (level.length > 0) {
    const found = await Promise.all(level.map(async (url) => {
      let response = await cache.match(url);
      if (!response) {
        response = await fetch(url);
        if (!isCacheableAsset(response)) {
          if (response.status !== 404 || required.has(url)) throw new Error(`asset unavailable: ${url}`);
          seen.delete(url);
          return [];
        }
        await cache.put(url, response.clone());
      }
      return /\.(?:js|css)$/.test(url) ? assetReferences(url, await response.text()) : [];
    }));
    level = [...new Set(found.flat())].filter((url) => !seen.has(url));
    for (const url of level) seen.add(url);
  }
  return [...seen];
}

/**
 * Save the shell's HTML with every static file it needs. The previous shell
 * stays in use until the new one is complete: a connection lost half way must
 * not leave a page whose scripts are missing.
 */
async function warmOfflineShell() {
  const response = await fetch(OFFLINE_SHELL, { credentials: "same-origin", cache: "no-store" });
  const type = response.headers.get("content-type") || "";
  // A login redirect or error page must never become the offline shell.
  if (!response.ok || response.redirected || !type.includes("text/html")) return;
  const html = await response.clone().text();
  const cache = await caches.open(CACHE);
  const shell = await caches.open(SHELL_CACHE);
  const entry = [...new Set((html.match(STATIC_ASSET_RE) || []).map(assetUrl))].sort();
  const saved = await shell.match(SHELL_ASSETS).then((stored) => stored?.json()).catch(() => null);
  const sameBuild = saved?.entry?.join() === entry.join()
    && (await Promise.all(saved.assets.map((url) => cache.match(url)))).every(Boolean);
  if (sameBuild) {
    await shell.put(OFFLINE_SHELL, response);
    return;
  }

  const assets = await cacheAssetTree(cache, entry);
  await shell.put(OFFLINE_SHELL, response);
  await shell.put(SHELL_ASSETS, new Response(JSON.stringify({ entry, assets }), { headers: { "content-type": "application/json" } }));
  // A new build replaces every file name: drop the previous builds' files.
  const keep = new Set(assets);
  await Promise.all((await cache.keys())
    .filter((request) => {
      const path = new URL(request.url).pathname;
      return path.startsWith("/_next/static/") && !keep.has(path);
    })
    .map((request) => cache.delete(request)));
}

let warming = null;

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "warm-offline-shell") {
    warming ??= warmOfflineShell().catch(() => {}).finally(() => { warming = null; });
    event.waitUntil(warming);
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

/** Server unreachable: open the offline shell, else the notice page. */
async function offlineNavigation(url) {
  if (await cachedShell()) return Response.redirect(offlineTarget(url), 302);
  return (await caches.match(OFFLINE_DOCUMENT)) ?? Response.error();
}

/** The page from the server; rejects after `timeout` ms (0: wait as long as it takes). */
function loadPage(event, timeout) {
  const page = (async () => (await event.preloadResponse) || fetch(event.request))();
  if (!timeout) return page;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("navigation timeout")), timeout);
    page.then(resolve, reject).finally(() => clearTimeout(timer));
  });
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
      const shell = await cachedShell();
      // Reached after another page failed to load: do not wait for the same
      // server again. Signed-in pages keep the cached copy current.
      if (shell && url.pathname === OFFLINE_SHELL) return shell;
      try {
        const response = await loadPage(event, shell ? NAVIGATION_TIMEOUT_MS : 0);
        if (response.status >= 500 && shell) {
          return Response.redirect(offlineTarget(url), 302);
        }
        return response;
      } catch {
        return offlineNavigation(url);
      }
    })());
  }
  // All RSC, API and data requests pass through directly without CacheStorage.
});

/* Notifications (src/lib/notifications/web-push-client.ts). The text comes ready
   from the backend and names no customer and no amount: the lock screen shows it. */
const OPEN_NOTIFICATION = "/notifications/open";
/** An app that iOS froze may never answer. */
const OPEN_ANSWER_MS = 1_500;

const appWindows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

self.addEventListener("push", (event) => {
  let message = null;
  try { message = event.data?.json(); } catch { /* shown without text below */ }
  // Safari takes the permission back when a push shows nothing.
  event.waitUntil((async () => {
    await self.registration.showNotification(message?.title || "Hải Đăng POS", {
      body: message?.body || "",
      icon: "/icon-192.png",
      ...(message?.tag ? { tag: message.tag } : {}),
      data: { open: message?.open ?? null },
    });
    for (const client of await appWindows()) client.postMessage({ type: "notification-received" });
  })());
});

function notificationUrl(open) {
  if (!open?.target) return "/notifications";
  const params = new URLSearchParams({ target: open.target });
  if (open.entityType) params.set("entityType", open.entityType);
  if (open.id) params.set("id", open.id);
  return `${OPEN_NOTIFICATION}?${params}`;
}

/** Asks the running app to go to `url`; false when it does not answer. */
function openInApp(client, url) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), OPEN_ANSWER_MS);
    channel.port1.onmessage = () => { clearTimeout(timer); resolve(true); };
    client.postMessage({ type: "open-notification", url }, [channel.port2]);
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = notificationUrl(event.notification.data?.open);
  event.waitUntil((async () => {
    const windows = await appWindows();
    const client = windows.find((item) => item.focused) ?? windows[0];
    if (!client) return self.clients.openWindow(url);
    const shown = await client.focus().catch(() => client);
    if (await openInApp(shown, url)) return;
    // No answer (login page, frozen app): load the screen in that window.
    await shown.navigate(url).catch(() => self.clients.openWindow(url));
  })());
});
