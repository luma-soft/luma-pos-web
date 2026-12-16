import type { AbstractIntlMessages } from "next-intl";

/**
 * Top-level message namespaces no client component reads through next-intl,
 * so the root NextIntlClientProvider leaves them out of every page's payload.
 * Server code (getTranslations) still sees the full catalog.
 *
 * - legacy: hashed keys read only through catalogText/legacyText, which use
 *   their own generated subset (src/lib/i18n/catalog-subset.generated.json).
 * - internalNotifications, mediaMetadata, stub: server-only copy.
 *
 * client-messages.test.mjs fails when client code starts referencing one of
 * these; remove it from the list then.
 */
export const SERVER_ONLY_NAMESPACES = ["legacy", "internalNotifications", "mediaMetadata", "stub"] as const;

export function clientMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  const picked: AbstractIntlMessages = {};
  for (const [namespace, value] of Object.entries(messages)) {
    if (!(SERVER_ONLY_NAMESPACES as readonly string[]).includes(namespace)) picked[namespace] = value;
  }
  return picked;
}
