import "server-only";

import { notFound } from "next/navigation";

import { type Locale, isLocale } from "@/lib/i18n/config";
import en, { type Dictionary } from "@/lib/i18n/dictionaries/en";
import { withFallback } from "@/lib/i18n/fallback";

const loaders: Record<Exclude<Locale, "en">, () => Promise<Dictionary>> = {
  am: () => import("@/lib/i18n/dictionaries/am").then((module) => module.default),
  om: () => import("@/lib/i18n/dictionaries/om").then((module) => module.default),
  so: () => import("@/lib/i18n/dictionaries/so").then((module) => module.default),
  ar: () => import("@/lib/i18n/dictionaries/ar").then((module) => module.default),
  ti: () => import("@/lib/i18n/dictionaries/ti").then((module) => module.default),
};

const filled = new Map<Locale, Promise<Dictionary>>();

/**
 * The dictionary for a language, any gap filled with the English text
 * (lib/i18n/fallback.ts). Server only: pages pass slices to client components.
 */
export function getDictionary(locale: Locale): Promise<Dictionary> {
  if (locale === "en") return Promise.resolve(en);
  let dictionary = filled.get(locale);
  if (!dictionary) {
    dictionary = loaders[locale]().then((translation) => withFallback<Dictionary>(en, translation));
    filled.set(locale, dictionary);
    dictionary.catch(() => filled.delete(locale));
  }
  return dictionary;
}

/**
 * The `lang` route param as a Locale, or a 404 for anything else. Every page
 * under app/[lang] calls this first.
 */
export function localeFromParam(lang: string): Locale {
  if (!isLocale(lang)) notFound();
  return lang;
}

export type { Dictionary };
