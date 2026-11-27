import type { Metadata } from "next";
import type { ReactNode } from "react";

import "../globals.css";

import { localeDirection } from "@/lib/i18n/config";
import { getPortalLocale, getPortalMessages } from "@/lib/i18n/portal";
import { PortalI18nProvider } from "@/lib/i18n/portal-client";
import { portalFontVariables } from "@/lib/portal-fonts";
import { siteUrl } from "@/lib/site";

/**
 * Root layout of the staff portal (/dashboard) and staff sign-in (/login),
 * kept out of search results. The public site has its own root layout under
 * app/[lang]; moving between the two is a full page load.
 *
 * The language is the signed-in user's profile setting, read from the cookie
 * the BFF keeps in step with it (lib/i18n/portal-locale.ts), so lang, dir
 * (Arabic is right-to-left) and the strings are right in the first HTML.
 * The sign-in pages stay English (app/(portal)/login/layout.tsx).
 */
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  // No template here: /login pages set complete titles, and app/(portal)/dashboard/layout.tsx
  // adds "— EZAC staff" for portal pages.
  title: "Staff portal — EZAC",
  robots: { index: false, follow: false },
};

export default async function PortalRootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const locale = await getPortalLocale();
  const messages = await getPortalMessages(locale);

  return (
    <html lang={locale} dir={localeDirection(locale)} className={`${portalFontVariables} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {/* First stop for keyboard users: jumps past the navigation to the page's <main id="main">. */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[100] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-navy focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-brand"
        >
          {messages.chrome.skipToContent}
        </a>
        <PortalI18nProvider locale={locale} messages={messages}>
          {children}
        </PortalI18nProvider>
      </body>
    </html>
  );
}
