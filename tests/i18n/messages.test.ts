import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import en from "@/lib/i18n/dictionaries/en";
import { withFallback } from "@/lib/i18n/fallback";
import { format } from "@/lib/i18n/messages";

describe("format", () => {
  it("fills placeholders", () => {
    expect(format("Wait {n} minutes", { n: 5 })).toBe("Wait 5 minutes");
    expect(format("{a} and {b}", { a: "x", b: "y" })).toBe("x and y");
  });

  it("fills every occurrence of a placeholder", () => {
    expect(format("{x}-{x}", { x: 1 })).toBe("1-1");
  });

  it("writes falsy values instead of dropping them", () => {
    expect(format("{n} items", { n: 0 })).toBe("0 items");
    expect(format("[{s}]", { s: "" })).toBe("[]");
  });

  it("leaves placeholders without a value as they are", () => {
    expect(format("Hello {name}", {})).toBe("Hello {name}");
  });

  it("ignores keys inherited from Object.prototype", () => {
    expect(format("{constructor} {toString}", {})).toBe("{constructor} {toString}");
  });

  it("inserts values literally, without replacement patterns", () => {
    expect(format("{x}", { x: "$& $1 $$" })).toBe("$& $1 $$");
  });

  it("leaves braces that are not a placeholder alone", () => {
    expect(format("{a-b} {} { n }", { n: 1 })).toBe("{a-b} {} { n }");
  });

  it("works with non-Latin text around placeholders", () => {
    expect(format("ከ{minimum} ራስ ጀምሮ", { minimum: 30 })).toBe("ከ30 ራስ ጀምሮ");
  });
});

describe("dictionaries", () => {
  /** Every leaf as "a.b.0.c", so a missing, extra or misplaced key shows up by name. */
  function keyPaths(value: unknown, prefix = ""): string[] {
    if (typeof value === "string") return [prefix];
    if (Array.isArray(value)) return value.flatMap((item, index) => keyPaths(item, `${prefix}.${index}`));
    if (value && typeof value === "object") {
      return Object.entries(value).flatMap(([key, item]) => keyPaths(item, prefix ? `${prefix}.${key}` : key));
    }
    return [`${prefix} (not text: ${typeof value})`];
  }

  const english = keyPaths(en);

  it.each(LOCALES.filter((locale) => locale !== "en"))("%s has the same keys as English", async (locale) => {
    const dictionary = (await import(`@/lib/i18n/dictionaries/${locale}/index.ts`)).default;
    const paths = keyPaths(dictionary);
    expect(paths.filter((path) => !english.includes(path)), "keys English doesn't have").toEqual([]);
    expect(english.filter((path) => !paths.includes(path)), "English keys missing").toEqual([]);
  });

  it("has a dictionary for each of the six languages", () => {
    expect([...LOCALES].sort()).toEqual(["am", "ar", "en", "om", "so", "ti"]);
  });
});

describe("withFallback", () => {
  const source = { a: "A", nested: { b: "B", c: "C" }, list: [{ q: "Q1" }, { q: "Q2" }] };

  it("keeps translated text", () => {
    const translation = { a: "α", nested: { b: "β", c: "γ" }, list: [{ q: "θ1" }, { q: "θ2" }] };
    expect(withFallback(source, translation)).toEqual(translation);
  });

  it("fills missing, empty and wrongly typed keys from English", () => {
    expect(withFallback(source, { a: "  ", nested: { b: "β" }, list: "oops" })).toEqual({
      a: "A",
      nested: { b: "β", c: "C" },
      list: [{ q: "Q1" }, { q: "Q2" }],
    });
  });

  it("reads a missing translation as English", () => {
    expect(withFallback(source, undefined)).toEqual(source);
    expect(withFallback(source, null)).toEqual(source);
  });

  it("drops keys English doesn't have", () => {
    expect(withFallback({ a: "A" }, { a: "α", extra: "x" })).toEqual({ a: "α" });
  });

  it("fills short arrays by position and keeps English's length", () => {
    expect(withFallback(source.list, [{ q: "θ1" }])).toEqual([{ q: "θ1" }, { q: "Q2" }]);
    expect(withFallback(source.list, [{ q: "θ1" }, { q: "θ2" }, { q: "θ3" }])).toEqual([{ q: "θ1" }, { q: "θ2" }]);
  });

  it("ignores keys inherited from Object.prototype", () => {
    expect(withFallback({ toString: "T" }, {})).toEqual({ toString: "T" });
  });
});
