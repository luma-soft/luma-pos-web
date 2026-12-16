import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

import en from "../../../messages/en.json";
import vi from "../../../messages/vi.json";
import { buildSubset } from "../../../scripts/generate-catalog-subset.mjs";
import { catalogText, catalogTextByFlag, legacyTextByFlag } from "./catalog-text";
import { settingsTextByFlag } from "./settings-text";

test("catalog subset matches the keys the source asks for", () => {
  const current = fs.readFileSync(path.join(import.meta.dir, "catalog-subset.generated.json"), "utf8");
  // Out of date: run `bun run i18n:subset` and commit the JSON.
  expect(current).toBe(buildSubset());
});

test("catalog-text does not bundle the full message catalogs", () => {
  const source = fs.readFileSync(path.join(import.meta.dir, "catalog-text.ts"), "utf8");
  expect(source).not.toMatch(/from\s+["'][^"']*messages\/(en|vi)\.json["']/);
});

test("lookups match the full catalogs, in either locale", () => {
  expect(catalogTextByFlag(true, "inventory.internalUse.reasons.gift")).toBe(vi.inventory.internalUse.reasons.gift);
  expect(catalogTextByFlag(false, "inventory.internalUse.reasons.gift")).toBe(en.inventory.internalUse.reasons.gift);
  expect(settingsTextByFlag(true, "ui.industries.cafe")).toBe(vi.settings.ui.industries.cafe);
  expect(legacyTextByFlag(false, "43e94e107c8f")).toBe(en.legacy["43e94e107c8f"]);
});

test("unknown keys fall back to the key and values are interpolated", () => {
  expect(catalogText("vi", "no.such.key")).toBe("no.such.key");
  expect(catalogText("en", "inventory.internalUse")).toBe("inventory.internalUse");
  const [key, template] = Object.entries(JSON.parse(fs.readFileSync(path.join(import.meta.dir, "catalog-subset.generated.json"), "utf8")).vi)
    .find(([, text]) => /\{\w+\}/.test(text));
  const name = template.match(/\{(\w+)\}/)[1];
  expect(catalogText("vi", key, { [name]: 42 })).toBe(template.replaceAll(`{${name}}`, "42"));
});
