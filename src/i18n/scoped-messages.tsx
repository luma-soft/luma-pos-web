"use client";

import { useMemo } from "react";
import { useLocale, useMessages, useTimeZone, type AbstractIntlMessages } from "next-intl";
import { IntlClientProvider } from "./intl-client-provider";
import { mergeMessages } from "./route-messages";

/** The root messages plus a screen's own subtrees (see RouteMessages). */
export function ScopedMessages({ extra, children }: { extra: AbstractIntlMessages; children: React.ReactNode }) {
  const locale = useLocale();
  const timeZone = useTimeZone();
  const base = useMessages();
  const messages = useMemo(() => mergeMessages(base, extra), [base, extra]);
  return (
    <IntlClientProvider locale={locale} timeZone={timeZone ?? "Asia/Ho_Chi_Minh"} messages={messages}>
      {children}
    </IntlClientProvider>
  );
}
