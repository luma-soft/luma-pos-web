import { expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { useTranslations } from "next-intl";

import en from "../../messages/en.json";
import vi from "../../messages/vi.json";
import { collect } from "../../scripts/client-message-keys.mjs";
import { clientMessages } from "./client-messages";
import { IntlClientProvider } from "./intl-client-provider";
import { mergeMessages, pickMessagePaths, ROUTE_MESSAGES } from "./route-messages";

const generated = JSON.parse(fs.readFileSync(path.join(import.meta.dir, "client-message-keys.generated.json"), "utf8"));
const analysis = collect();

function has(messages, key) {
  let value = messages;
  for (const segment of key.split(".")) {
    if (!value || typeof value !== "object" || !(segment in value)) return false;
    value = value[segment];
  }
  return true;
}

test("client message keys match the source (run `bun run i18n:client-keys`)", () => {
  expect(generated).toEqual(analysis.keys);
});

test("every key client code references is in the messages sent to the browser", () => {
  for (const [name, messages] of [["en", en], ["vi", vi]]) {
    // Route-scoped subtrees arrive with their screen (RouteMessages).
    const picked = mergeMessages(clientMessages(messages), pickMessagePaths(messages, Object.keys(ROUTE_MESSAGES)));
    const missing = analysis.keys.filter((key) => has(messages, key) && !has(picked, key));
    expect({ locale: name, missing }).toEqual({ locale: name, missing: [] });
  }
});

// A root translator called with a key only known at run time can reach any
// namespace. These are the reviewed kinds: error codes from server actions
// (all "errors" subtrees are kept, plus every key spelled in src/backend) and
// label keys held as literals in data (kept by the literal scan). Anything
// else must use a literal key or a `ns.prefix.${…}` template.
const REVIEWED_RUNTIME_KEY = /(^|[.\s(])(res|result|payload|paymentJson|preview|generated|summaryQuery)\.error\b|^(error|message|issue|rawError)\b|formState\.errors\.|errors\.serverError|\b(labelKey|errorKey|successKey|key)\b|Tx$|KEYS\[|TitleKey\[|movementTypeKey\(|actionErrorKey\(/;

test("root translators read run-time keys only in reviewed ways", () => {
  const unreviewed = analysis.rootDynamicCalls.filter((call) => !REVIEWED_RUNTIME_KEY.test(call.split(": ").slice(1).join(": ").replace(/ as never$/, "")));
  expect(unreviewed).toEqual([]);
  expect(analysis.unknownNamespace).toEqual([]);
});

test("the browser gets far fewer messages than the server", () => {
  const full = JSON.stringify(vi).length;
  const picked = JSON.stringify(clientMessages(vi)).length;
  expect(picked).toBeLessThan(full * 0.8);
  expect(clientMessages(vi).pos).toBeDefined();
});

function Probe({ id }) {
  const t = useTranslations();
  return createElement("span", null, t(id));
}

test("a key missing from the trimmed messages renders empty, never the raw key", () => {
  const html = renderToStaticMarkup(createElement(
    IntlClientProvider,
    { locale: "vi", timeZone: "Asia/Ho_Chi_Minh", messages: { common: { ok: "Đồng ý" } } },
    createElement(Probe, { id: "common.ok" }),
    createElement(Probe, { id: "pos.notSentToBrowser" }),
  ));
  expect(html).toBe("<span>Đồng ý</span><span></span>");
});

test("route-scoped messages stay out of the root provider and are read only by their screen", () => {
  const related = (key, scoped) => key === scoped || key.startsWith(`${scoped}.`) || scoped.startsWith(`${key}.`);
  for (const [scoped, folders] of Object.entries(ROUTE_MESSAGES)) {
    expect(has(clientMessages(vi), scoped)).toBe(false);
    expect(has(pickMessagePaths(vi, [scoped]), scoped)).toBe(true);
    const outside = [];
    for (const [key, files] of analysis.keySources) {
      if (!related(key, scoped)) continue;
      for (const file of files) {
        if (!file.startsWith("src/i18n/") && !folders.some((folder) => file.startsWith(folder))) outside.push(`${key} ← ${file}`);
      }
    }
    expect({ scoped, outside }).toEqual({ scoped, outside: [] });
  }
});

test("a screen's own messages are readable inside RouteMessages, with the root ones", async () => {
  const { ScopedMessages } = await import("./scoped-messages.tsx");
  const html = renderToStaticMarkup(createElement(
    IntlClientProvider,
    { locale: "vi", timeZone: "Asia/Ho_Chi_Minh", messages: clientMessages(vi) },
    createElement(ScopedMessages, { extra: pickMessagePaths(vi, ["notifications.activity"]) },
      createElement(Probe, { id: "notifications.activity.customerActor" }),
      createElement(Probe, { id: "common.close" })),
    createElement(Probe, { id: "notifications.activity.customerActor" }),
  ));
  expect(html).toBe(`<span>${vi.notifications.activity.customerActor}</span><span>${vi.common.close}</span><span></span>`);
});
