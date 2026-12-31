import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(
  new URL("./settings-client.tsx", import.meta.url),
  "utf8",
);

test("the opened bank picker overlays the form instead of changing its layout", () => {
  assert.match(
    source,
    /className="absolute inset-x-0 top-full z-\[\d+\] mt-1 overflow-hidden/,
  );
});

test("the default account star has a selected visual state", () => {
  assert.match(source, /account\.isDefault && "[^"]*bg-primary-[^"]*"/);
  assert.match(
    source,
    /<Star className=\{cn\("w-3\.5 h-3\.5", account\.isDefault && "fill-current"\)\}/,
  );
});

test("a reload keeps the shown accounts, with their message and open form", () => {
  assert.match(source, /accountsLoading=\{Boolean\(lazyLoading\.payments\) && !bankAccounts\}/);
});

test("the SePay key can be entered, is never shown, and its absence is visible", () => {
  const field = source.slice(source.indexOf('id="sepay-webhook-key"'), source.indexOf('id="sepay-webhook-key-hint"'));
  assert.match(field, /type="password"/);
  assert.match(field, /set\("webhookSecret", e\.target\.value\)/);
  assert.match(source, /webhookEnabled && !account\.webhookSecretSet && !account\.apiKeySet && \(/);
});

test("an account warns when received transfers are not confirmed automatically", () => {
  assert.match(source, /account\.webhookEnabled && !autoConfirm && \(/);
  assert.match(source, /autoConfirm=\{sepayNotificationsEnabled\}/);
});

test("saving the payment methods keeps the SePay switch and limit set in the other tab", () => {
  assert.match(source, /payments: \{ \.\.\.pm, \.\.\.sepayLimits, sepayNotificationsEnabled \}/);
  assert.match(source, /onLimitSaved=\{\(usage\) => setSepayLimits\(/);
});
