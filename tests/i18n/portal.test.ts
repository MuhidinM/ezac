import { describe, expect, it } from "vitest";

import { errorText, fieldErrorText, warningText } from "@/lib/api/error-text";
import { ApiError, fieldErrorMap, parseFieldErrors } from "@/lib/api/errors";
import { ASNAF, DOCUMENT_TYPES, optionLists } from "@/lib/backoffice/options";
import { NAV_SECTIONS, SEGMENT_LABELS, roleKey, roleLabel } from "@/components/dashboard/nav-config";
import type { SessionInfo } from "@/lib/api/types";
import en from "@/lib/i18n/dictionaries/en/portal";
import { isPreferredLanguageValue, portalLocaleFrom } from "@/lib/i18n/portal-locale";

describe("portal language", () => {
  it.each(["en", "am", "om", "so", "ar", "ti"])("reads %s from the cookie or profile", (value) => {
    expect(portalLocaleFrom(value)).toBe(value);
  });

  it.each([undefined, null, "", "fr", "AM", "amharic"])("reads %j as English", (value) => {
    expect(portalLocaleFrom(value)).toBe("en");
  });

  it("takes the six codes and the empty string (clear) in PATCH /me, nothing else", () => {
    for (const value of ["en", "am", "om", "so", "ar", "ti", ""]) expect(isPreferredLanguageValue(value)).toBe(true);
    for (const value of ["fr", " am", null, 1, undefined]) expect(isPreferredLanguageValue(value)).toBe(false);
  });
});

describe("option lists", () => {
  it("builds the English lists from the dictionary, codes unchanged", () => {
    expect(ASNAF[0]).toEqual({ value: "poor", label: "Poor (Faqir)" });
    expect(DOCUMENT_TYPES.map((option) => option.value)).toContain("photo");
    expect(DOCUMENT_TYPES.map((option) => option.value)).toContain("kebele_id");
  });

  it("translates labels only, keeps the English order and fills gaps from English", () => {
    const lists = optionLists({ ...en.options, sex: { female: "Dhalattuu", male: "" } });
    expect(lists.sex).toEqual([
      { value: "male", label: "Male" },
      { value: "female", label: "Dhalattuu" },
    ]);
    expect(lists.asnaf).toHaveLength(ASNAF.length);
  });
});

describe("navigation", () => {
  it("names every item and section from the dictionary", () => {
    for (const section of NAV_SECTIONS) {
      expect(section.label).toBe(en.nav.sections[section.key]);
      for (const item of section.items) expect(item.title).toBe(en.nav.items[item.key]);
    }
    expect(SEGMENT_LABELS["field-officers"]).toBe("Field officers");
  });

  it("picks the role name", () => {
    const base: SessionInfo = { username: "x", roles: [], allRoles: [], isAdmin: false, isBranch: false, isStaff: true };
    expect(roleKey({ ...base, isAdmin: true })).toBe("admin");
    expect(roleKey({ ...base, isBranch: true })).toBe("branch");
    expect(roleKey({ ...base, roles: ["FIELD_OFFICER"] })).toBe("fieldOfficer");
    expect(roleLabel(base)).toBe("Staff user");
  });
});

describe("server messages", () => {
  const translated = {
    ...en.errors,
    offline: "Hidhaannii hin jiru.",
    codes: { ...en.errors.codes, VERSION_CONFLICT: "Namni biraa jijjiireera." },
    fields: {
      ...en.errors.fields,
      SIZE: "Arfiilee {min} hanga {max} galchi",
      "OUT_OF_RANGE:min": "Yoo xiqqaate {min}",
      COUNT_OUT_OF_RANGE: "Lakkoofsa 0 hanga 50 galchi.",
    },
  };

  it("uses a translated code text", () => {
    const error = new ApiError("Version is stale", 409, [], null, "VERSION_CONFLICT");
    expect(errorText(error, translated, "fallback")).toBe("Namni biraa jijjiireera.");
  });

  it("keeps the server's message while the code's text is still English", () => {
    const error = new ApiError("Access denied: only BRANCH may do this", 403, [], null, "ROLE_NOT_ALLOWED");
    expect(errorText(error, translated, "fallback")).toBe("Access denied: only BRANCH may do this");
    expect(errorText(error, en.errors, "fallback")).toBe("Access denied: only BRANCH may do this");
  });

  it("keeps the server's message for an unknown code or none", () => {
    expect(errorText(new ApiError("Odd", 400, [], null, "SOMETHING_NEW"), translated, "fb")).toBe("Odd");
    expect(errorText(new ApiError("Plain", 400), translated, "fb")).toBe("Plain");
    expect(errorText(new ApiError(" ", 400), translated, "fb")).toBe("fb");
  });

  it("says offline in the user's language", () => {
    expect(errorText(new ApiError("No connection.", 0), translated, "fb")).toBe("Hidhaannii hin jiru.");
    expect(errorText(new ApiError("No connection.", 0), en.errors, "fb")).toBe("No connection.");
  });

  it("falls back for errors that aren't from the server", () => {
    expect(errorText(new TypeError("x is undefined"), translated, "fb")).toBe("fb");
    expect(errorText(new Error("Images must be 5 MB or smaller."), translated, "fb")).toBe("Images must be 5 MB or smaller.");
  });

  it("fills a field error's params into its text", () => {
    expect(fieldErrorText({ message: "size must be between 1 and 50", code: "SIZE", params: { min: 1, max: 50 } }, translated)).toBe(
      "Arfiilee 1 hanga 50 galchi",
    );
  });

  it("uses the variant the params fill, and translates codes without params", () => {
    expect(fieldErrorText({ message: "must be at least 1", code: "OUT_OF_RANGE", params: { min: 1 } }, translated)).toBe("Yoo xiqqaate 1");
    expect(fieldErrorText({ message: "must be 0 to 50", code: "COUNT_OUT_OF_RANGE" }, translated)).toBe("Lakkoofsa 0 hanga 50 galchi.");
  });

  it("keeps the server's field message when params are missing or the text is untranslated", () => {
    expect(fieldErrorText({ message: "must be at least 1", code: "OUT_OF_RANGE" }, translated)).toBe("must be at least 1");
    expect(fieldErrorText({ message: "must not be blank", code: "REQUIRED" }, translated)).toBe("must not be blank");
    expect(fieldErrorText({ message: "Amount above 10,000,000", code: "AMOUNT_TOO_LARGE" }, en.errors)).toBe("Amount above 10,000,000");
    expect(fieldErrorText({ message: "bad" }, translated)).toBe("bad");
  });

  it("translates warnings by code", () => {
    const texts = { MEMBER_INCOME_MISMATCH: "Galiin wal hin simu." };
    expect(warningText({ code: "MEMBER_INCOME_MISMATCH", message: "Income differs" }, texts)).toBe("Galiin wal hin simu.");
    expect(warningText({ code: "MEMBER_INCOME_MISMATCH", message: "Income differs" }, en.review.warnings)).toBe("Income differs");
    expect(warningText({ code: "OTHER", message: "Other" }, texts)).toBe("Other");
  });
});

describe("field errors", () => {
  it("keeps code and params, and only scalar params", () => {
    expect(
      parseFieldErrors([
        { field: "a", message: "m", code: "Size", params: { min: 1, max: 50, nested: { x: 1 }, nan: Number.NaN } },
        { field: "b", message: "n", code: "" },
        { field: "c" },
        null,
      ]),
    ).toEqual([
      { field: "a", message: "m", code: "Size", params: { min: 1, max: 50 } },
      { field: "b", message: "n" },
    ]);
  });

  it("maps field errors through a text function", () => {
    const errors = [{ field: "a", message: "m", code: "X" }];
    expect(fieldErrorMap(errors)).toEqual({ a: "m" });
    expect(fieldErrorMap(errors, (error) => `${error.code}!`)).toEqual({ a: "X!" });
  });
});
