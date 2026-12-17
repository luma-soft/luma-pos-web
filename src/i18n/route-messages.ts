import type { AbstractIntlMessages } from "next-intl";

/**
 * Message subtrees read by a single screen, sent with that screen (its page
 * wraps its content in <RouteMessages paths={[…]}>) instead of with every page
 * through the root provider. Each maps to the folders whose code may read it;
 * client-messages.test.mjs fails when code elsewhere does.
 * notifications.activity: one label per audited action, entity and field
 * (~22 KB, ~7 KB gzip), read only by the notifications screen.
 */
export const ROUTE_MESSAGES: Record<string, readonly string[]> = {
  "notifications.activity": ["src/app/(app)/notifications/"],
};

/** Only `paths` (dotted) of `messages`, nested as in the catalog. */
export function pickMessagePaths(messages: AbstractIntlMessages, paths: readonly string[]): AbstractIntlMessages {
  const out: Record<string, unknown> = {};
  for (const path of paths) {
    const segments = path.split(".");
    let source: unknown = messages;
    for (const segment of segments) {
      source = source && typeof source === "object" ? (source as Record<string, unknown>)[segment] : undefined;
    }
    if (source === undefined) continue;
    let target = out;
    for (const segment of segments.slice(0, -1)) {
      target = (target[segment] ??= {}) as Record<string, unknown>;
    }
    target[segments.at(-1)!] = source;
  }
  return out as AbstractIntlMessages;
}

/** `messages` without `paths`. */
export function omitMessagePaths(messages: AbstractIntlMessages, paths: readonly string[]): AbstractIntlMessages {
  let result = messages;
  for (const path of paths) result = omit(result, path.split(".")) as AbstractIntlMessages;
  return result;
}

function omit(value: unknown, segments: string[]): unknown {
  if (!value || typeof value !== "object") return value;
  const [head, ...rest] = segments;
  if (!(head in value)) return value;
  const copy = { ...(value as Record<string, unknown>) };
  if (rest.length) copy[head] = omit(copy[head], rest);
  else delete copy[head];
  return copy;
}

/** Deep merge: `extra` adds to (and wins over) `base`. */
export function mergeMessages(base: AbstractIntlMessages, extra: AbstractIntlMessages): AbstractIntlMessages {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(extra)) {
    const current = out[key];
    out[key] = value && typeof value === "object" && current && typeof current === "object"
      ? mergeMessages(current as AbstractIntlMessages, value as AbstractIntlMessages)
      : value;
  }
  return out as AbstractIntlMessages;
}
