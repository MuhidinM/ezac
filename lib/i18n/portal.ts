import "server-only";

import { cookies } from "next/headers";

import type { Locale } from "@/lib/i18n/config";
import { PORTAL_LOCALE_COOKIE, portalLocaleFrom } from "@/lib/i18n/portal-locale";
import { type Dictionary, getDictionary } from "@/lib/i18n/server";

export type PortalMessages = Dictionary["portal"];

/** The signed-in user's portal language, from the cookie the BFF keeps in step with their profile. */
export async function getPortalLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  return portalLocaleFrom(cookieStore.get(PORTAL_LOCALE_COOKIE)?.value);
}

/** The portal strings in a language, any gap filled with English (getDictionary). */
export async function getPortalMessages(locale: Locale): Promise<PortalMessages> {
  return (await getDictionary(locale)).portal;
}
