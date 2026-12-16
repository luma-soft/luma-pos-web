import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

import en from "../../messages/en.json";
import { clientMessages, SERVER_ONLY_NAMESPACES } from "./client-messages";

const root = path.resolve(import.meta.dir, "../..");
const extensions = [".ts", ".tsx", ".js", ".jsx", ".mjs"];

function existingFile(base) {
  for (const candidate of [base, ...extensions.map((ext) => base + ext), ...extensions.map((ext) => path.join(base, `index${ext}`))]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function resolveImport(specifier, from) {
  if (specifier.startsWith(".")) return existingFile(path.resolve(path.dirname(from), specifier));
  if (specifier.startsWith("@/")) {
    return existingFile(path.join(root, "src", specifier.slice(2))) ?? existingFile(path.join(root, "vendor/backend/src", specifier.slice(2)));
  }
  if (specifier.startsWith("@backend/")) return existingFile(path.join(root, "vendor/backend/src", specifier.slice(9)));
  return null;
}

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(tsx?|jsx?)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
  });
}

// Every module a "use client" file can load (static and dynamic imports).
function clientModules() {
  const seen = new Set(sourceFiles(path.join(root, "src")).filter((file) => /^\s*["']use client["']/.test(fs.readFileSync(file, "utf8"))));
  const queue = [...seen];
  while (queue.length > 0) {
    const file = queue.shift();
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(/(?:^|[^\w.])(?:import|export)\s+(type\s+)?(?:[^'";]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)) {
      if (match[1]) continue;
      const resolved = resolveImport(match[2] ?? match[3], file);
      if (resolved && !seen.has(resolved)) {
        seen.add(resolved);
        queue.push(resolved);
      }
    }
  }
  return [...seen];
}

// catalogText/legacyText/settingsText read their own subset, not next-intl.
const OWN_CATALOG = new Set(["src/lib/i18n/catalog-text.ts", "src/lib/i18n/settings-text.ts", "src/lib/i18n/catalog-subset.generated.json"]);
const OWN_CATALOG_CALL = /\b(?:catalogText|catalogTextByFlag|legacyText|legacyTextByFlag|settingsText|settingsTextByFlag)\(\s*[^,()]+,\s*["'`][^"'`]*["'`]/g;

test("client code never reads a namespace left out of the client messages", () => {
  const modules = clientModules();
  expect(modules.length).toBeGreaterThan(100);
  const offenders = [];
  for (const file of modules) {
    const relative = path.relative(root, file);
    if (OWN_CATALOG.has(relative)) continue;
    const source = fs.readFileSync(file, "utf8").replace(OWN_CATALOG_CALL, "");
    for (const namespace of SERVER_ONLY_NAMESPACES) {
      // "ns.key", `ns.${…}`, useTranslations("ns"), t.raw("ns"), …
      if (new RegExp(`["'\`]${namespace}\\.|\\(\\s*["'\`]${namespace}["'\`]`).test(source)) offenders.push(`${relative}: ${namespace}`);
    }
  }
  expect(offenders).toEqual([]);
});

test("server-only namespaces exist and are the only ones dropped", () => {
  for (const namespace of SERVER_ONLY_NAMESPACES) expect(en).toHaveProperty([namespace]);
  const picked = clientMessages(en);
  expect(Object.keys(picked).sort()).toEqual(Object.keys(en).filter((key) => !SERVER_ONLY_NAMESPACES.includes(key)).sort());
  expect(picked.pos).toBe(en.pos);
});
