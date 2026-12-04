import { expect, test } from "bun:test";
import { actionErrorKey } from "./action-error";

test("stale server action maps to the reload message", () => {
  const error = new Error('Server Action "7f0d3a" was not found on the server. \nRead more: https://nextjs.org');
  error.name = "UnrecognizedActionError";
  expect(actionErrorKey(error)).toBe("common.staleVersion");
});

test("network failure maps to the connection message", () => {
  expect(actionErrorKey(new TypeError("Failed to fetch"))).toBe("common.networkError");
});

test("other errors stay generic", () => {
  expect(actionErrorKey(new Error("boom"))).toBe("common.error");
});
