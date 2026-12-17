"use client";

import { useCallback, useRef, useState } from "react";
import { IntlErrorCode, NextIntlClientProvider, type AbstractIntlMessages, type IntlError } from "next-intl";

function loadFullMessages(locale: string): Promise<AbstractIntlMessages> {
  return (locale === "vi" ? import("../../messages/vi.json") : import("../../messages/en.json"))
    .then((module) => module.default as AbstractIntlMessages);
}

/**
 * Client side of the root i18n provider. It gets the trimmed messages
 * (client-messages.ts); should a component ask for a key that was left out,
 * it renders nothing for that string (never the raw key), loads the full
 * catalog for the locale once (a separate chunk) and re-renders with it.
 */
export function IntlClientProvider({
  locale,
  timeZone,
  messages,
  children,
}: {
  locale: string;
  timeZone: string;
  messages: AbstractIntlMessages;
  children: React.ReactNode;
}) {
  const [fullMessages, setFullMessages] = useState<AbstractIntlMessages | null>(null);
  const loading = useRef(false);

  const loadFull = useCallback(() => {
    if (loading.current || typeof window === "undefined") return;
    loading.current = true;
    loadFullMessages(locale).then(setFullMessages, () => { loading.current = false; });
  }, [locale]);

  const onError = useCallback((error: IntlError) => {
    if (error.code === IntlErrorCode.MISSING_MESSAGE && !fullMessages) {
      // Called while rendering: load after it.
      queueMicrotask(loadFull);
      return;
    }
    console.error(error);
  }, [fullMessages, loadFull]);

  const getMessageFallback = useCallback(({ error, namespace, key }: { error: IntlError; namespace?: string; key: string }) => {
    if (error.code === IntlErrorCode.MISSING_MESSAGE && !fullMessages) return "";
    return [namespace, key].filter(Boolean).join(".");
  }, [fullMessages]);

  return (
    <NextIntlClientProvider
      locale={locale}
      timeZone={timeZone}
      messages={fullMessages ?? messages}
      onError={onError}
      getMessageFallback={getMessageFallback}
    >
      {children}
    </NextIntlClientProvider>
  );
}
