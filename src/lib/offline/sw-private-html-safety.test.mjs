import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const sw = readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../../../public/offline.html", import.meta.url), "utf8");
const routes = readFileSync(new URL("./offline-routes.ts", import.meta.url), "utf8");

test("SW never caches authenticated HTML, RSC or API responses", () => {
  expect(sw).toMatch(/const CACHE = "lumapos-static-v\d+";/);
  expect(sw).toContain('if (req.mode === "navigate" && !url.pathname.startsWith("/api/"))');
  expect(sw).not.toContain("c.put(req, copy)");
  // Only static assets are stored, never an HTML page.
  expect(sw).toContain('!(response.headers.get("content-type") || "").includes("text/html")');
  // The offline shell is cached only when it is a real, non-redirected HTML page.
  expect(sw).toContain("if (!response.ok || response.redirected || !type.includes(\"text/html\")) return;");
});

test("offline fallback is a public recovery page", () => {
  expect(html).toContain("Không có kết nối mạng");
  expect(html).toContain('href="/pos"');
  expect(html).not.toContain("supabase");
  expect(html).not.toContain("customerId");
});

test("SW and the shell agree on the offline screens", () => {
  const list = (source, pattern) => JSON.parse(`[${source.match(pattern)[1].replace(/,\s*$/, "")}]`);
  const swScreens = list(sw, /const OFFLINE_SCREENS = \[([^\]]*)\]/);
  const shellScreens = list(routes, /export const OFFLINE_SCREENS = \[([^\]]*)\] as const/);
  expect(swScreens).toEqual(shellScreens);
});
