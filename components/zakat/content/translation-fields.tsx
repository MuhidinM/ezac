"use client";

import { FormField } from "@/components/dashboard/form-field";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import {
  TRANSLATION_LANGS,
  translationErrorKey,
  translationGeneralErrors,
  translationInputProps,
  type TranslationLang,
  type TranslationsForm,
} from "@/components/zakat/content/translations";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";

export const TRANSLATIONS_TITLE = "Translations (optional)";
export const TRANSLATIONS_HINT =
  "Shown when the app or website is in that language. Leave a field empty to show the English text; emptying a saved text removes it.";

/** One translated field: its label (the language is added), length limit and, for long texts, rows. */
export type TranslationField<F extends string> = { key: F; label: string; maxLength: number; rows?: number };

/**
 * The texts in Afaan Oromoo, Somali, Arabic and Tigrinya, one language at a
 * time: a language select, then the same fields and limits as English.
 * Arabic inputs are right to left. Server errors such as
 * `translations.om.summary` show on their input; the parent switches to the
 * first language with an error (firstTranslationErrorLang).
 */
export function TranslationFields<F extends string>({
  idPrefix,
  fields,
  value,
  lang,
  onLangChange,
  onChange,
  errors,
}: {
  idPrefix: string;
  fields: readonly TranslationField<F>[];
  value: TranslationsForm<F>;
  lang: TranslationLang;
  onLangChange: (lang: TranslationLang) => void;
  onChange: (lang: TranslationLang, field: F, text: string) => void;
  errors: Record<string, string>;
}) {
  const label = TRANSLATION_LANGS.find((item) => item.code === lang)?.label ?? lang;
  const hasError = (code: TranslationLang) => Object.keys(errors).some((key) => key.startsWith(`translations.${code}`));
  const hasText = (code: TranslationLang) => fields.some((field) => value[code][field.key].trim() !== "");
  const general = translationGeneralErrors(
    errors,
    fields.map((field) => field.key),
  );

  return (
    <div className="grid gap-4">
      {general.length > 0 ? <InlineAlert>{general.join(" ")}</InlineAlert> : null}
      <FormField label="Language" htmlFor={`${idPrefix}-lang`} className="sm:max-w-xs">
        <NativeSelect id={`${idPrefix}-lang`} value={lang} onChange={(e) => onLangChange(e.target.value as TranslationLang)}>
          {TRANSLATION_LANGS.map((item) => (
            <option key={item.code} value={item.code}>
              {item.label}
              {hasError(item.code) ? " (check)" : hasText(item.code) ? " (entered)" : ""}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {fields.map((field) => {
        const id = `${idPrefix}-${lang}-${field.key}`;
        const text = value[lang][field.key];
        const common = {
          id,
          ...translationInputProps(lang),
          maxLength: field.maxLength,
          value: text,
        };
        return (
          <FormField
            key={id}
            label={`${field.label} in ${label}`}
            htmlFor={id}
            hint={field.rows ? `${text.length}/${field.maxLength}` : undefined}
            error={errors[translationErrorKey(lang, field.key)]}
          >
            {field.rows ? (
              <Textarea {...common} rows={field.rows} onChange={(e) => onChange(lang, field.key, e.target.value)} />
            ) : (
              <Input {...common} onChange={(e) => onChange(lang, field.key, e.target.value)} />
            )}
          </FormField>
        );
      })}
    </div>
  );
}
