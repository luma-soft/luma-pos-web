import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { PWA_LAUNCH_IMAGES } from "./pwa-launch-images.ts";

test("every launch image exists at the exact pixel size of its screen", () => {
  for (const { url } of PWA_LAUNCH_IMAGES) {
    const [, width, height, scale] = url.match(/(\d+)x(\d+)@(\d)x/).map(Number);
    const png = readFileSync(new URL(`../../public${url}`, import.meta.url));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([width * scale, height * scale]);
  }
});
