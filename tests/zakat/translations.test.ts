import { describe, expect, it } from "vitest";

import {
  CAUSE_TRANSLATION_FIELDS,
  firstTranslationErrorLang,
  REGION_TRANSLATION_FIELDS,
  STORY_TRANSLATION_FIELDS,
  translationGeneralErrors,
  translationInputProps,
  translationsPayload,
  translationsToForm,
} from "@/components/zakat/content/translations";

describe("translationsToForm", () => {
  it("fills every language and field, empty where nothing is stored", () => {
    const form = translationsToForm({ om: { title: "Bishaan", body: null } }, CAUSE_TRANSLATION_FIELDS);
    expect(form.om).toEqual({ title: "Bishaan", description: "", body: "" });
    expect(form.ar).toEqual({ title: "", description: "", body: "" });
    expect(Object.keys(form)).toEqual(["om", "so", "ar", "ti"]);
  });
  it("reads a missing or null translations as empty", () => {
    expect(translationsToForm(undefined, REGION_TRANSLATION_FIELDS).ti).toEqual({ name: "" });
    expect(translationsToForm(null, REGION_TRANSLATION_FIELDS).so).toEqual({ name: "" });
  });
});

describe("translationsPayload", () => {
  const stored = translationsToForm(
    { om: { title: "Mata duree", summary: "Gabaabaa", body: "Qaama" }, ar: { title: "عنوان", summary: "", body: "" } },
    STORY_TRANSLATION_FIELDS,
  );

  it("is left out when nothing changed, so the stored texts stay", () => {
    expect(translationsPayload(stored, stored, STORY_TRANSLATION_FIELDS)).toBeUndefined();
  });

  it("sends only the touched language, with all its fields", () => {
    const form = { ...stored, om: { ...stored.om, summary: "Haaraa " } };
    expect(translationsPayload(form, stored, STORY_TRANSLATION_FIELDS)).toEqual({
      om: { title: "Mata duree", summary: "Haaraa", body: "Qaama" },
    });
  });

  it("sends a blank text, which removes it", () => {
    const form = { ...stored, ar: { ...stored.ar, title: "   " } };
    expect(translationsPayload(form, stored, STORY_TRANSLATION_FIELDS)).toEqual({ ar: { title: "", summary: "", body: "" } });
  });

  it("ignores changes in surrounding spaces only", () => {
    const form = { ...stored, om: { ...stored.om, title: " Mata duree " } };
    expect(translationsPayload(form, stored, STORY_TRANSLATION_FIELDS)).toBeUndefined();
  });

  it("sends new texts on a new record, and nothing for languages left empty", () => {
    const empty = translationsToForm(undefined, REGION_TRANSLATION_FIELDS);
    const form = { ...empty, so: { name: "Gobolka" } };
    expect(translationsPayload(form, empty, REGION_TRANSLATION_FIELDS)).toEqual({ so: { name: "Gobolka" } });
  });
});

describe("translation errors", () => {
  it("finds the first language with an error", () => {
    expect(firstTranslationErrorLang({ title: "x", "translations.ar.title": "too long" })).toBe("ar");
    expect(firstTranslationErrorLang({ "translations.ti": "bad", "translations.so.body": "x" })).toBe("so");
    expect(firstTranslationErrorLang({ title: "x" })).toBeNull();
  });
  it("lists errors that no input shows", () => {
    const errors = { "translations.om.summary": "too long", "translations.fr": "unknown language", title: "required" };
    expect(translationGeneralErrors(errors, STORY_TRANSLATION_FIELDS)).toEqual(["translations.fr: unknown language"]);
    // A cause has no summary, so that error has no input there.
    expect(translationGeneralErrors(errors, CAUSE_TRANSLATION_FIELDS)).toEqual([
      "translations.om.summary: too long",
      "translations.fr: unknown language",
    ]);
  });
});

describe("translationInputProps", () => {
  it("writes Arabic right to left", () => {
    expect(translationInputProps("ar")).toEqual({ lang: "ar", dir: "rtl" });
    expect(translationInputProps("ti")).toEqual({ lang: "ti", dir: "ltr" });
  });
});
