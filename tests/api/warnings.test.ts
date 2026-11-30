import { describe, expect, it } from "vitest";

import { parseWarnings } from "@/lib/api/warnings";

describe("parseWarnings", () => {
  it("reads {code, message, params} objects on the envelope (answer 7.5)", () => {
    const params = { actualEePercent: 22.5, targetEePercent: 30, basis: "COUNT", pooledRows: 40 };
    expect(
      parseWarnings({ success: true, data: {}, warnings: [{ code: "TRACK_SPLIT_OFF_TARGET", message: "Off target", params }] }),
    ).toEqual([{ code: "TRACK_SPLIT_OFF_TARGET", message: "Off target", params }]);
  });

  it("keeps each code once and gives missing params as {}", () => {
    const warnings = parseWarnings({ warnings: [{ code: "A" }, { code: "A", message: "again" }, { code: "B", params: [1] }] });
    expect(warnings).toEqual([
      { code: "A", message: null, params: {} },
      { code: "B", message: null, params: {} },
    ]);
  });

  it("ignores missing, empty and malformed warnings, and warnings inside data", () => {
    expect(parseWarnings(null)).toEqual([]);
    expect(parseWarnings({ success: true, data: { warnings: [{ code: "A" }] } })).toEqual([]);
    expect(parseWarnings({ warnings: "TRACK_SPLIT_OFF_TARGET" })).toEqual([]);
    expect(parseWarnings({ warnings: ["TRACK_SPLIT_OFF_TARGET", "", 3, null, { message: "no code" }] })).toEqual([]);
  });
});
