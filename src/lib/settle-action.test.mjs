import { expect, test } from "bun:test";
import { redirect } from "next/navigation";
import { settleAction } from "./settle-action";

test("a lost connection becomes a failure result and a redirect still redirects", async () => {
  expect(await settleAction(Promise.resolve({ ok: true, data: 1 }))).toEqual({ ok: true, data: 1 });
  expect(await settleAction(Promise.reject(new TypeError("Failed to fetch")))).toEqual({ ok: false, error: "errors.noConfirmation" });
  await expect(settleAction((async () => redirect("/login"))())).rejects.toThrow("NEXT_REDIRECT");
});
