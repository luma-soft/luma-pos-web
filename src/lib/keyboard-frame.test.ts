import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { isOpaqueColor, keyboardFrame, revealDelta } from "./keyboard-frame";

const base = { innerHeight: 812, clientHeight: 812, viewportHeight: 812, offsetTop: 0, scale: 1 };

describe("keyboardFrame", () => {
  test("closed when the whole layout is visible or only browser chrome moved", () => {
    assert.deepEqual(keyboardFrame(base), { open: false, inset: 0, height: 0, visibleHeight: 812 });
    assert.equal(keyboardFrame({ ...base, viewportHeight: 740 }).open, false);
  });

  test("open when the keyboard covers the layout", () => {
    assert.deepEqual(keyboardFrame({ ...base, viewportHeight: 416 }), { open: true, inset: 396, height: 396, visibleHeight: 416 });
  });

  test("still open after iOS pans the page and shrinks innerHeight", () => {
    assert.deepEqual(keyboardFrame({ ...base, innerHeight: 416, viewportHeight: 416, offsetTop: 396 }), { open: true, inset: 0, height: 396, visibleHeight: 416 });
    assert.deepEqual(keyboardFrame({ ...base, innerHeight: 682, viewportHeight: 416, offsetTop: 257 }), { open: true, inset: 139, height: 396, visibleHeight: 416 });
  });

  test("pinch zoom is not a keyboard", () => {
    assert.equal(keyboardFrame({ ...base, viewportHeight: 406, scale: 2 }).open, false);
  });
});

describe("revealDelta", () => {
  test("leaves a visible field alone", () => assert.equal(revealDelta(100, 150, 50, 400), 0));
  test("moves by the smallest amount", () => {
    assert.equal(revealDelta(530, 594, 50, 400), 194);
    assert.equal(revealDelta(20, 70, 50, 400), -30);
  });
  test("keeps the start of a field taller than the band", () => assert.equal(revealDelta(300, 900, 50, 400), 250));
});

test("isOpaqueColor tells sheets from dimmed backdrops", () => {
  for (const color of ["rgb(0, 0, 0)", "rgb(242, 242, 247)", "oklch(0.245 0.007 70)", "rgba(255, 255, 255, 1)"]) assert.equal(isOpaqueColor(color), true, color);
  for (const color of ["transparent", "rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0.4)", "oklab(0 0 0 / 0.4)"]) assert.equal(isOpaqueColor(color), false, color);
});
