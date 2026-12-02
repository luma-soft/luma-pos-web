/* LumaPOS PWA: cache only public, immutable app assets and the public
   offline POS shell (/pos-offline, rendered without any tenant/user data).
   NEVER persist authenticated HTML/RSC/API: /pos includes store/customer data.
   The offline shell renders the POS from the device's own scoped IndexedDB
   snapshot (src/lib/offline/pos-boot-snapshot.ts). */
const CACHE = "lumapos-static-v9";
const SHELL_CACHE = "lumapos-pos-shell-v1";
const APP_SHELL = ["/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-180.png"];
const OFFLINE_DOCUMENT = "/offline.html";
const POS_SHELL = "/pos-offline";
const STATIC_ASSET_RE = /\/_next\/static\/[^"'\\\s)<>?#]+/g;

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
async function warmPosShell() {
  const response = await fetch(POS_SHELL, { credentials: "same-origin", cache: "no-store" });
  const type = response.headers.get("content-type") || "";
  // A login redirect or error page must never become the offline shell.
  if (!response.ok || response.redirected || !type.includes("text/html")) return;
  const html = await response.clone().text();
  const cache = await caches.open(CACHE);
  const assets = new Set(html.match(STATIC_ASSET_RE) || []);
  for (const css of [...assets].filter((url) => url.endsWith(".css"))) {
    try {
      const cssResponse = await fetch(css);
      if (!cssResponse.ok) continue;
      await cache.put(css, cssResponse.clone());
      for (const url of (await cssResponse.text()).match(STATIC_ASSET_RE) || []) assets.add(url);
    } catch { /* keep warming the rest */ }
  }
  await Promise.all([...assets].map(async (url) => {
    if (await cache.match(url)) return;
    await cache.add(url).catch(() => {});
  }));
  const shell = await caches.open(SHELL_CACHE);
  await shell.put(POS_SHELL, response);
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "warm-pos-shell") {
    event.waitUntil(warmPosShell().catch(() => {}));
  }
});

async function cachedShell() {
  const shell = await caches.open(SHELL_CACHE);
  return shell.match(POS_SHELL);
}

/** Server unreachable: open the offline POS (same URL for reloads), else the notice page. */
async function offlineNavigation(url) {
  const shell = await cachedShell();
  if (shell) {
    if (url.pathname === POS_SHELL) return shell;
    return Response.redirect(POS_SHELL, 302);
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
      if (response.ok) {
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
  // the public offline POS shell, which reads only this device's own data.
  if (req.mode === "navigate" && !url.pathname.startsWith("/api/")) {
    event.respondWith((async () => {
      try {
        const response = await fetch(req);
        if (response.status >= 500) {
          const fallback = await cachedShell();
          if (fallback) return url.pathname === POS_SHELL ? fallback : Response.redirect(POS_SHELL, 302);
        }
        return response;
      } catch {
        return offlineNavigation(url);
      }
    })());
  }
  // All RSC, API and data requests pass through directly without CacheStorage.
});
