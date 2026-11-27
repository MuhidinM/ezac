import { DEFAULT_LOCALE, type Locale, isLocale } from "@/lib/i18n/config";

/**
 * The staff portal's language. It is the user's profile setting
 * (`preferredLanguage` on GET/PATCH /api/auth/v1/me, RR 25.6), copied into
 * this cookie by the BFF whenever it reads or saves the profile, so the
 * portal's root layout can render lang, dir and the strings on the server.
 * The portal has no URL prefix. Separate from the public site's LOCALE_COOKIE:
 * a staff member's portal language says nothing about the site they browse.
 */
export const PORTAL_LOCALE_COOKIE = "ezac_portal_locale";

export const PORTAL_LOCALE_COOKIE_OPTIONS = {
  path: "/",
  sameSite: "lax" as const,
  httpOnly: true,
  maxAge: 60 * 60 * 24 * 365,
};

/** The cookie's (or the profile's) value as a portal language: English for anything unknown or empty. */
export function portalLocaleFrom(value: string | null | undefined): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/**
 * What PATCH /me takes in `preferredLanguage`: a language code, or "" to
 * clear it (the portal then shows English). Anything else is refused.
 */
export function isPreferredLanguageValue(value: unknown): value is Locale | "" {
  return value === "" || (typeof value === "string" && isLocale(value));
}
