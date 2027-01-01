import assert from "node:assert/strict";
import { test } from "node:test";
import { isFileLink, opensInPlace } from "./installed-app";

const origin = "https://pos.example";
const blank = (href: string) => opensInPlace({ href, target: "_blank", download: false }, origin);

test("app screens open in place", () => {
  for (const href of ["/products/1?unit=cái", "/pos?sourceMode=edit", `${origin}/purchases/new?copyFrom=1`, "/partners?tab=customers"]) {
    assert.equal(blank(href), true, href);
  }
});

test("files, print pages, the PDF reader and other sites keep the browser's behaviour", () => {
  for (const href of ["/api/media/1", "/orders/1/print", "/library/pdf/1", "/files/a.pdf", "https://my.sepay.vn/", "tel:0900"]) {
    assert.equal(blank(href), false, href);
  }
});

test("only new-tab links are touched", () => {
  assert.equal(opensInPlace({ href: "/pos", target: "", download: false }, origin), false);
  assert.equal(opensInPlace({ href: "/pos", target: "_blank", download: true }, origin), false);
});

test("file links go to the share sheet", () => {
  const file = (href: string, target = "", download = false) => isFileLink({ href, target, download }, origin);
  assert.equal(file("/accounting/revenue-book/export?period=custom", "", true), true);
  assert.equal(file(`blob:${origin}/0b1c`, "", true), true);
  assert.equal(file("/api/mobile/library?open=1", "_blank"), true);
  assert.equal(file("/api/mobile/photo/1", "_blank"), false);
  assert.equal(file("/products/1", "_blank"), false);
  assert.equal(file("https://cdn.example/a.pdf", "", true), false);
});
