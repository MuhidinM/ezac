"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { Direction } from "radix-ui";

import { type FieldError } from "@/lib/api/errors";
import { errorText, fieldErrorText } from "@/lib/api/error-text";
import { type OptionLists, optionLists } from "@/lib/backoffice/options";
import { DEFAULT_LOCALE, type Locale, localeDirection } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import en from "@/lib/i18n/dictionaries/en/portal";
import { format } from "@/lib/i18n/messages";

export type PortalMessages = Dictionary["portal"];

export type PortalI18n = {
  locale: Locale;
  dir: "ltr" | "rtl";
  /** The portal strings (lib/i18n/dictionaries/<lang>/portal.ts). */
  t: PortalMessages;
  /** Fills {placeholders}: format(t.wizard.stepOf, { step: 2, total: 9 }). */
  format: typeof format;
  /** Option lists with labels in this language; the codes stay the API's. */
  options: OptionLists;
  /** A failed request in words: the error code's text, else the server's message, else `fallback`. */
  errorText: (error: unknown, fallback: string) => string;
  /** A field error in words, from its code and params, else the server's message. */
  fieldErrorText: (error: Pick<FieldError, "message" | "code" | "params">) => string;
};

function portalI18n(locale: Locale, t: PortalMessages): PortalI18n {
  return {
    locale,
    dir: localeDirection(locale),
    t,
    format,
    options: optionLists(t.options),
    errorText: (error, fallback) => errorText(error, t.errors, fallback),
    fieldErrorText: (error) => fieldErrorText(error, t.errors),
  };
}

const ENGLISH = portalI18n(DEFAULT_LOCALE, en);

const PortalI18nContext = createContext<PortalI18n | null>(null);

/**
 * The staff portal's language, for its client components. Mounted by the
 * portal's root layout with the user's language and its strings (already
 * filled with English where a translation has gaps).
 */
export function PortalI18nProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: PortalMessages;
  children: ReactNode;
}) {
  const value = useMemo(() => portalI18n(locale, messages), [locale, messages]);
  return (
    <PortalI18nContext.Provider value={value}>
      {/* Radix menus, dialogs and tooltips read the direction from here (keyboard arrows, placement). */}
      <Direction.DirectionProvider dir={value.dir}>{children}</Direction.DirectionProvider>
    </PortalI18nContext.Provider>
  );
}

/**
 * The portal strings in the user's language. Outside the provider (tests,
 * a component reused elsewhere) it answers in English instead of failing.
 */
export function usePortalT(): PortalI18n {
  return useContext(PortalI18nContext) ?? ENGLISH;
}
