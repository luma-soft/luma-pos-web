import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { getLocale, getMessages, getTimeZone } from "next-intl/server";
import { clientMessages } from "@/i18n/client-messages";
import { IntlClientProvider } from "@/i18n/intl-client-provider";
import { getTheme, getMode, getSidebarState } from "@/lib/theme/cookie";
import { ServiceWorkerRegister } from "@/components/sw-register";
import { SafariChromeColorSync } from "@/components/safari-chrome-color-sync";
import { PageScrollbarWidth } from "@/components/page-scrollbar-width";
import { ConfirmDialogProvider } from "@/components/confirm-dialog-provider";
import { PrintShareSheet } from "@/components/print/print-share-sheet";
import { InstalledAppLinks } from "@/components/installed-app-links";
import { KeyboardAvoider } from "@/components/keyboard-avoider";
import { DismissKeyboardOnOutsidePress } from "@/components/dismiss-keyboard-on-outside-press";
import { DATA_TABLE_FILL_INIT } from "@/lib/data-table-fill";
import { PWA_LAUNCH_IMAGES } from "@/lib/pwa-launch-images";
import { REVEAL_STREAMED_CONTENT_INIT } from "@/lib/streamed-content-reveal";
import { PREFERENCE_INIT } from "@/lib/theme/client-preference";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hải Đăng POS",
  description: "Hải Đăng POS — Quản lý bán hàng",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Hải Đăng POS", startupImage: PWA_LAUNCH_IMAGES },
  // Next writes only the unprefixed name; iOS ignores the launch images without this one.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: { icon: "/icon-192.png", apple: "/icon-180.png" },
  // iOS Safari wraps phone numbers in tel: links before React hydrates, which
  // breaks hydration (e.g. store phone in print previews). Links are explicit.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // Initial value (grouped background) for the launch screen; SafariChromeColorSync
  // then follows the visible top surface of each page at runtime.
  // Light is the default mode, whatever the OS appearance.
  themeColor: "#F2F2F7",
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();
  const timeZone = await getTimeZone();
  const theme = await getTheme();
  const mode = await getMode();
  const sidebar = await getSidebarState();

  return (
    <html
      lang={locale}
      data-theme={theme}
      data-mode={mode}
      data-sidebar={sidebar}
      data-scroll-behavior="smooth"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <script dangerouslySetInnerHTML={{ __html: REVEAL_STREAMED_CONTENT_INIT }} />
        <Script id="mode-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: PREFERENCE_INIT }} />
        <Script id="data-table-fill-init" strategy="beforeInteractive" dangerouslySetInnerHTML={{ __html: DATA_TABLE_FILL_INIT }} />
        <ServiceWorkerRegister />
        <SafariChromeColorSync />
        <PageScrollbarWidth />
        <IntlClientProvider locale={locale} timeZone={timeZone} messages={clientMessages(messages)}>
          <DismissKeyboardOnOutsidePress />
          <KeyboardAvoider />
          <InstalledAppLinks />
          <ConfirmDialogProvider>{children}</ConfirmDialogProvider>
          <PrintShareSheet />
        </IntlClientProvider>
      </body>
    </html>
  );
}
