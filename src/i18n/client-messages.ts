import type { AbstractIntlMessages } from "next-intl";
import clientKeys from "./client-message-keys.generated.json";

/**
 * The messages the root NextIntlClientProvider sends to the browser: only the
 * keys client code can read (scripts/client-message-keys.mjs finds them; run
 * `bun run i18n:client-keys` after changing translations in client code).
 * Server code (getTranslations) still reads the full catalog. If a client
 * component asks for a key left out anyway, IntlClientProvider loads the
 * full catalog instead of showing the raw key.
 */
const KEPT = new Set<string>(clientKeys);

function pick(value: unknown, path: string): unknown {
  if (path && KEPT.has(path)) return value;
  if (!value || typeof value !== "object") return undefined;
  const picked: Record<string, unknown> = {};
  let any = false;
  for (const [key, child] of Object.entries(value)) {
    const result = pick(child, path ? `${path}.${key}` : key);
    if (result !== undefined) {
      picked[key] = result;
      any = true;
    }
  }
  return any ? picked : undefined;
}

export function clientMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  return (pick(messages, "") ?? {}) as AbstractIntlMessages;
}
