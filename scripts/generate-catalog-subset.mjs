#!/usr/bin/env node
// Builds src/lib/i18n/catalog-subset.generated.json: only the message keys that
// catalogText / legacyText / settingsText (and their *ByFlag forms) can look up.
// Those helpers run in client components, so importing messages/en.json and
// vi.json whole put ~600 KB of translations into most client bundles.
//
//   node scripts/generate-catalog-subset.mjs          write the file
//   node scripts/generate-catalog-subset.mjs --check  fail if it is out of date
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(root, "src");
const outFile = path.join(srcDir, "lib/i18n/catalog-subset.generated.json");
const helperFiles = new Set(
  ["src/lib/i18n/catalog-text.ts", "src/lib/i18n/settings-text.ts"].map((file) => path.join(root, file)),
);
const locales = ["en", "vi"];

// Name of each helper → prefix it adds to the key it is given.
const helpers = {
  catalogText: "",
  catalogTextByFlag: "",
  legacyText: "legacy.",
  legacyTextByFlag: "legacy.",
  settingsText: "settings.",
  settingsTextByFlag: "settings.",
};
const callPattern = new RegExp(`\\b(${Object.keys(helpers).join("|")})\\s*\\(`, "g");

function sourceFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full));
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name) && !/\.test\.\w+$/.test(entry.name)) files.push(full);
  }
  return files;
}

// Second argument of the call that starts at `index` (just after the "(").
function secondArgument(source, index) {
  const args = [""];
  let depth = 0;
  let quote = null;
  for (let i = index; i < source.length; i += 1) {
    const char = source[i];
    if (quote) {
      args[args.length - 1] += char;
      if (char === "\\") {
        args[args.length - 1] += source[i + 1];
        i += 1;
      } else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    else if ("([{".includes(char)) depth += 1;
    else if (")]}".includes(char)) {
      if (depth === 0) break;
      depth -= 1;
    } else if (char === "," && depth === 0) {
      args.push("");
      continue;
    }
    args[args.length - 1] += char;
  }
  return args[1]?.trim() ?? "";
}

// Exact keys and key prefixes (template literals) the source can ask for.
function collectUsage() {
  const exact = new Set();
  const prefixes = new Set();
  const problems = [];
  for (const file of sourceFiles(srcDir)) {
    const source = fs.readFileSync(file, "utf8");
    callPattern.lastIndex = 0;
    let match;
    while ((match = callPattern.exec(source))) {
      const before = source.slice(Math.max(0, match.index - 9), match.index);
      if (/function\s*$/.test(before)) continue; // the helper's own declaration
      const base = helpers[match[1]];
      const arg = secondArgument(source, match.index + match[0].length);
      const literal = /^"([^"\\]*)"$|^'([^'\\]*)'$|^`([^`$\\]*)`$/.exec(arg);
      if (literal) {
        exact.add(base + (literal[1] ?? literal[2] ?? literal[3]));
        continue;
      }
      if (helperFiles.has(file)) continue; // wrappers forward their caller's key
      const template = /^`([^`$]*)\$\{/.exec(arg);
      if (template) {
        // Keep the whole subtree under the last complete segment before `${`.
        const head = base + template[1];
        prefixes.add(head.slice(0, head.lastIndexOf(".") + 1));
        continue;
      }
      problems.push(`${path.relative(root, file)}: ${match[1]}(…, ${arg.slice(0, 60)})`);
    }
  }
  return { exact, prefixes, problems };
}

function flatten(value, prefix, out) {
  if (typeof value === "string") out[prefix] = value;
  else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) flatten(child, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

export function buildSubset() {
  const { exact, prefixes, problems } = collectUsage();
  if (problems.length > 0) {
    throw new Error(
      "These calls pass a key the generator cannot read; use a string literal or a template literal with a fixed prefix:\n"
        + problems.join("\n"),
    );
  }
  const subset = {};
  for (const locale of locales) {
    const messages = JSON.parse(fs.readFileSync(path.join(root, "messages", `${locale}.json`), "utf8"));
    const flat = flatten(messages, "", {});
    const picked = {};
    for (const key of Object.keys(flat).sort()) {
      if (exact.has(key) || [...prefixes].some((prefix) => key.startsWith(prefix))) picked[key] = flat[key];
    }
    subset[locale] = picked;
  }
  return `${JSON.stringify(subset, null, 1)}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const next = buildSubset();
  if (process.argv.includes("--check")) {
    const current = fs.existsSync(outFile) ? fs.readFileSync(outFile, "utf8") : "";
    if (current !== next) {
      console.error("catalog-subset.generated.json is out of date: run `bun run i18n:subset`.");
      process.exit(1);
    }
  } else {
    fs.writeFileSync(outFile, next);
    console.log(`Wrote ${path.relative(root, outFile)} (${Buffer.byteLength(next)} bytes)`);
  }
}
