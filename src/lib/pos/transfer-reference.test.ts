import assert from "node:assert/strict";
import { test } from "node:test";
import { createTransferReference } from "./transfer-reference";

test("the transfer content has the shape the backend matches on", () => {
  assert.match(createTransferReference(new Date("2026-12-27T08:09:10.123Z")), /^LUMA261227080910[A-Z0-9]{4}$/);
  assert.ok(new Set(Array.from({ length: 50 }, () => createTransferReference())).size > 45);
});
