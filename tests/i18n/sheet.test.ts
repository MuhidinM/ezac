import { describe, expect, it } from "vitest";

import { parseCsv, toCsv } from "../../scripts/i18n.mjs";

describe("translation sheet CSV", () => {
  it("round-trips commas, quotes, line breaks, edge spaces and non-Latin text", () => {
    const rows = [
      ["key", "en", "am", "ar"],
      ["a.b", 'Say "hi", then go', "ሰላም፣ ይሂዱ", "مرحبا"],
      ["a.c", "Line one\nLine two", "", ""],
      ["a.d", "See ", " አንቀጽ 4 መሠረት።", ""],
    ];
    const csv = toCsv(rows);
    expect(csv.startsWith("﻿")).toBe(true);
    expect(parseCsv(csv)).toEqual(rows);
  });

  it("reads CRLF and LF files and skips blank lines", () => {
    expect(parseCsv("key,en\r\nx,1\n\ny,2")).toEqual([
      ["key", "en"],
      ["x", "1"],
      ["y", "2"],
    ]);
  });

  it("refuses a sheet that ends inside a quote", () => {
    expect(() => parseCsv('key,en\nx,"open')).toThrow(/quoted cell/);
  });
});
