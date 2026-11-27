import { describe, expect, it } from "vitest";

import { parseWarnings } from "@/lib/api/warnings";

describe("parseWarnings", () => {
  it("reads plain codes on the envelope", () => {
    expect(parseWarnings({ success: true, data: {}, warnings: ["TRACK_SPLIT_OFF_TARGET"] })).toEqual([
      { code: "TRACK_SPLIT_OFF_TARGET", message: null, details: {} },
    ]);
  });

  it("reads objects with a message and keeps the other fields", () => {
    const warnings = parseWarnings({
      success: true,
      warnings: [{ code: "TRACK_SPLIT_OFF_TARGET", message: "EE share 12%, target 30%", eePercent: 12, targetEePercent: 30 }],
    });
    expect(warnings).toEqual([
      { code: "TRACK_SPLIT_OFF_TARGET", message: "EE share 12%, target 30%", details: { eePercent: 12, targetEePercent: 30 } },
    ]);
  });

  it("also reads data.warnings, each code once", () => {
    const warnings = parseWarnings({
      success: true,
      warnings: ["TRACK_SPLIT_OFF_TARGET"],
      data: { id: 1, warnings: [{ code: "TRACK_SPLIT_OFF_TARGET" }, { code: "OTHER" }] },
    });
    expect(warnings.map((warning) => warning.code)).toEqual(["TRACK_SPLIT_OFF_TARGET", "OTHER"]);
  });

  it("ignores missing, empty and malformed warnings", () => {
    expect(parseWarnings(null)).toEqual([]);
    expect(parseWarnings({ success: true, data: null })).toEqual([]);
    expect(parseWarnings({ success: true, data: [1, 2], warnings: "TRACK_SPLIT_OFF_TARGET" })).toEqual([]);
    expect(parseWarnings({ warnings: ["", 3, null, { message: "no code" }] })).toEqual([]);
  });
});
