import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { REVEAL_STREAMED_CONTENT_INIT } from "./streamed-content-reveal";

const nextRoot = dirname(createRequire(import.meta.url).resolve("next/package.json"));
const reactServer = readFileSync(join(nextRoot, "dist/compiled/react-dom/cjs/react-dom-server.node.production.js"), "utf8");

test("React still times the reveal of streamed content with $RT", () => {
  // Fails after an upgrade that changes the runtime: check whether the wait is still there.
  expect(reactServer).toContain("$RT=performance.now()");
  expect(reactServer).toContain("$RT+300-a");
});

test("the wait is over as soon as the content arrives, whatever React writes", () => {
  const window = {};
  new Function("window", REVEAL_STREAMED_CONTENT_INIT)(window);
  window.$RT = 260;
  expect(window.$RT + 300 - 285).toBeLessThanOrEqual(0);
});
