#!/usr/bin/env node
// Copies the data files pdf.js loads at run time (character maps, fallback
// fonts, image decoders, colour profiles) from node_modules to public/pdfjs.
// Releases run `next build` directly, so the copies are committed; run this
// after every pdfjs-dist upgrade. `--check` fails when they are out of date.
//
//   node scripts/sync-pdfjs-assets.mjs [--check]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = path.join(root, "node_modules/pdfjs-dist");
const target = path.join(root, "public/pdfjs");
// The quickjs sandbox runs scripts embedded in PDFs, which the viewer never
// does; the "nowasm" decoders only serve browsers without WebAssembly.
const wanted = {
  cmaps: () => true,
  standard_fonts: () => true,
  iccs: () => true,
  wasm: (name) => !/quickjs|nowasm/i.test(name),
};

export function pdfjsAssets() {
  return Object.entries(wanted).flatMap(([dir, keep]) =>
    fs.readdirSync(path.join(source, dir)).filter(keep).sort().map((name) => `${dir}/${name}`));
}

export function outdatedPdfjsAssets() {
  const expected = pdfjsAssets();
  const present = fs.existsSync(target)
    ? fs.readdirSync(target, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name !== ".DS_Store")
      .map((entry) => path.relative(target, path.join(entry.parentPath, entry.name)))
    : [];
  return [
    ...expected.filter((file) => !present.includes(file)
      || !fs.readFileSync(path.join(source, file)).equals(fs.readFileSync(path.join(target, file)))),
    ...present.filter((file) => !expected.includes(file)),
  ];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const outdated = outdatedPdfjsAssets();
    if (outdated.length > 0) {
      console.error(`public/pdfjs is out of date (${outdated.length} files). Run: bun run pdfjs:assets`);
      process.exit(1);
    }
  } else {
    for (const dir of Object.keys(wanted)) fs.rmSync(path.join(target, dir), { recursive: true, force: true });
    for (const file of pdfjsAssets()) {
      fs.mkdirSync(path.dirname(path.join(target, file)), { recursive: true });
      fs.copyFileSync(path.join(source, file), path.join(target, file));
    }
  }
}
