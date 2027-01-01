import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");
const ORIGIN = "https://pos.test";
const absolute = (value) => new URL(typeof value === "string" ? value : value.url, ORIGIN).href;

function fakeCaches() {
  const stores = new Map();
  const open = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const entries = stores.get(name);
    return {
      match: async (key) => entries.get(absolute(key))?.clone(),
      put: async (key, response) => { entries.set(absolute(key), response); },
      delete: async (key) => entries.delete(absolute(key)),
      keys: async () => [...entries.keys()].map((url) => ({ url })),
    };
  };
  return {
    open: async (name) => open(name),
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (key) => { for (const name of stores.keys()) { const hit = await open(name).match(key); if (hit) return hit; } },
  };
}

/** Runs public/sw.js against `files` (path → body, or a function returning a Response). */
function worker(files) {
  const listeners = {};
  const caches = fakeCaches();
  const requested = [];
  const fetchFile = async (input) => {
    const path = new URL(absolute(input)).pathname;
    requested.push(path);
    const file = files[path];
    if (typeof file === "function") return file();
    if (file === undefined) return new Response("missing", { status: 404 });
    return new Response(file, { headers: { "content-type": path.startsWith("/_next") ? "application/javascript" : "text/html" } });
  };
  const self = { addEventListener: (type, listener) => { listeners[type] = listener; }, location: { origin: ORIGIN } };
  new Function("self", "caches", "fetch", source)(self, caches, fetchFile);
  const warm = async () => {
    let done;
    listeners.message({ data: { type: "warm-offline-shell" }, waitUntil: (promise) => { done = promise; } });
    await done;
  };
  const navigate = async (path) => {
    let answer;
    listeners.fetch({ request: { method: "GET", mode: "navigate", url: ORIGIN + path }, preloadResponse: Promise.resolve(undefined), respondWith: (promise) => { answer = promise; } });
    return answer;
  };
  const shellHtml = async () => (await (await caches.open("lumapos-offline-shell-v2")).match("/offline"))?.text();
  const has = async (path) => Boolean(await caches.match(path));
  return { files, requested, warm, navigate, shellHtml, has };
}

const page = (entry) => `<script src="/_next/static/chunks/${entry}.js"></script>`;

test("the shell also saves scripts and fonts that are loaded later", async () => {
  const sw = worker({
    "/offline": `${page("main")}<link href="/_next/static/chunks/a.css">`,
    "/_next/static/chunks/main.js": 'load("static/chunks/dialog.js"); note("static/chunks/not-a-file.js")',
    "/_next/static/chunks/dialog.js": 'load("static/chunks/scanner.js")',
    "/_next/static/chunks/scanner.js": "",
    "/_next/static/chunks/a.css": "@font-face{src:url(../media/f.woff2)}",
    "/_next/static/media/f.woff2": "font",
  });
  await sw.warm();
  expect(await sw.shellHtml()).toContain("main.js");
  for (const path of ["chunks/dialog.js", "chunks/scanner.js", "media/f.woff2"]) expect(await sw.has(`/_next/static/${path}`)).toBe(true);
});

test("a connection lost while saving a new build keeps the previous shell usable", async () => {
  const sw = worker({ "/offline": page("old"), "/_next/static/chunks/old.js": "" });
  await sw.warm();
  sw.files["/offline"] = page("new");
  sw.files["/_next/static/chunks/new.js"] = 'load("static/chunks/part.js")';
  sw.files["/_next/static/chunks/part.js"] = () => { throw new TypeError("Failed to fetch"); };
  await sw.warm();
  expect(await sw.shellHtml()).toContain("old.js");
  expect(await sw.has("/_next/static/chunks/old.js")).toBe(true);

  sw.files["/_next/static/chunks/part.js"] = "";
  await sw.warm();
  expect(await sw.shellHtml()).toContain("new.js");
  // The previous build's files are dropped once the new one is complete.
  expect(await sw.has("/_next/static/chunks/old.js")).toBe(false);
});

test("an unchanged build is not downloaded again", async () => {
  const sw = worker({ "/offline": page("main"), "/_next/static/chunks/main.js": "" });
  await sw.warm();
  sw.requested.length = 0;
  await sw.warm();
  expect(sw.requested).toEqual(["/offline"]);
});

test("pages open in the shell when the server is down, and pass through when it answers", async () => {
  const sw = worker({ "/offline": page("main"), "/_next/static/chunks/main.js": "", "/pos": "live" });
  await sw.warm();
  expect(await (await sw.navigate("/pos")).text()).toBe("live");
  for (const answer of [() => new Response("down", { status: 502 }), () => { throw new TypeError("Failed to fetch"); }]) {
    sw.files["/pos"] = answer;
    const response = await sw.navigate("/pos");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toEndWith("/offline?screen=pos");
  }
});

test("the saved shell opens at once, without waiting for a server that just failed", async () => {
  const sw = worker({ "/offline": page("main"), "/_next/static/chunks/main.js": "" });
  await sw.warm();
  sw.requested.length = 0;
  sw.files["/offline"] = () => new Promise(() => {});
  expect(await (await sw.navigate("/offline?screen=pos")).text()).toContain("main.js");
  expect(sw.requested).toEqual([]);
});
