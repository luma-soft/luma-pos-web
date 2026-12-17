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
    const picked = clientMessages(messages);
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
