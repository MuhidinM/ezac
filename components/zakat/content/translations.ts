/**
 * Texts of causes, stories and regions in Afaan Oromoo, Somali, Arabic and
 * Tigrinya (backend answer 6.1). Create and update take an optional
 * `translations` object, `{om: {title, …}, so: {…}, ar: {…}, ti: {…}}`, and
 * the admin responses return it. Amharic keeps its own `…Am` fields.
 *
 * Saving: leaving `translations` out keeps what is stored, and a blank text
 * removes that text. So only the languages the admin changed are sent, each
 * with all its fields as they now read; an unknown language or field is 400
 * with a field error such as `translations.om.summary`.
 */

export const TRANSLATION_LANGS = [
  { code: "om", label: "Afaan Oromoo" },
  { code: "so", label: "Somali" },
  { code: "ar", label: "Arabic" },
  { code: "ti", label: "Tigrinya" },
] as const;

export type TranslationLang = (typeof TRANSLATION_LANGS)[number]["code"];

/** The texts of one record in each language, as the admin API returns and takes them. */
export type Translations<F extends string> = Partial<Record<TranslationLang, Partial<Record<F, string | null>>>> | null;

/** The same texts as form inputs: every language and field, "" where none. */
export type TranslationsForm<F extends string> = Record<TranslationLang, Record<F, string>>;

/** The translated fields per record type; their lengths are the English fields'. */
export const CAUSE_TRANSLATION_FIELDS = ["title", "description", "body"] as const;
export const STORY_TRANSLATION_FIELDS = ["title", "summary", "body"] as const;
export const REGION_TRANSLATION_FIELDS = ["name"] as const;

/** Props for a translation input: Arabic right to left, the rest left to right, and the language for fonts and screen readers. */
export function translationInputProps(lang: TranslationLang): { lang: TranslationLang; dir: "ltr" | "rtl" } {
  return { lang, dir: lang === "ar" ? "rtl" : "ltr" };
}

/** The stored texts as form inputs ("" for anything missing, also when an older gateway sends no `translations`). */
export function translationsToForm<F extends string>(
  saved: Translations<F> | undefined,
  fields: readonly F[],
): TranslationsForm<F> {
  const form = {} as TranslationsForm<F>;
  for (const { code } of TRANSLATION_LANGS) {
    const texts = {} as Record<F, string>;
    for (const field of fields) texts[field] = saved?.[code]?.[field] ?? "";
    form[code] = texts;
  }
  return form;
}

/**
 * The `translations` to send: only the languages whose texts changed from
 * `initial`, each with all of its fields trimmed ("" removes a text).
 * undefined when nothing changed, so the request leaves `translations` out
 * and the stored texts stay.
 */
export function translationsPayload<F extends string>(
  form: TranslationsForm<F>,
  initial: TranslationsForm<F>,
  fields: readonly F[],
): Partial<Record<TranslationLang, Record<F, string>>> | undefined {
  const payload: Partial<Record<TranslationLang, Record<F, string>>> = {};
  for (const { code } of TRANSLATION_LANGS) {
    const changed = fields.some((field) => form[code][field].trim() !== initial[code][field].trim());
    if (!changed) continue;
    const texts = {} as Record<F, string>;
    for (const field of fields) texts[field] = form[code][field].trim();
    payload[code] = texts;
  }
  return Object.keys(payload).length > 0 ? payload : undefined;
}

/** The field-error key of one translated text: "translations.om.summary". */
export function translationErrorKey(lang: TranslationLang, field: string): string {
  return `translations.${lang}.${field}`;
}

/**
 * The first language with a field error (`translations.om.summary` or
 * `translations.om`), so the editor can switch to it; null when none.
 */
export function firstTranslationErrorLang(errors: Record<string, string>): TranslationLang | null {
  for (const { code } of TRANSLATION_LANGS) {
    const prefix = `translations.${code}`;
    if (Object.keys(errors).some((key) => key === prefix || key.startsWith(`${prefix}.`))) return code;
  }
  return null;
}

/**
 * Field errors on `translations` that no input shows: the whole object, an
 * unknown language (`translations.fr`), or a language as a whole
 * (`translations.om`).
 */
export function translationGeneralErrors(errors: Record<string, string>, fields: readonly string[]): string[] {
  return Object.entries(errors)
    .filter(([key]) => {
      if (key !== "translations" && !key.startsWith("translations.")) return false;
      const [, lang, field] = key.split(".");
      const known = TRANSLATION_LANGS.some((item) => item.code === lang);
      return !(known && field !== undefined && fields.includes(field));
    })
    .map(([key, message]) => `${key}: ${message}`);
}
