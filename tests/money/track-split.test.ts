import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api/errors";
import {
  monthLabel,
  rowShares,
  splitRowLabel,
  splitStatus,
  splitWarningText,
  trackChangeProblem,
  trackOf,
  trackPath,
  trackTargetProblem,
  type TrackSplitRow,
} from "@/lib/zakat/track";

const row = (ee: [number, number], direct: [number, number], extra: Partial<TrackSplitRow> = {}): TrackSplitRow => ({
  ee: { count: ee[0], amountEtb: ee[1] },
  direct: { count: direct[0], amountEtb: direct[1] },
  eePercentByAmount: null,
  eePercentByCount: null,
  ...extra,
});

describe("rowShares", () => {
  it("reads the backend's shares by amount and by count", () => {
    expect(rowShares(row([3, 45_000], [7, 55_000], { eePercentByAmount: 44.9, eePercentByCount: 31 }))).toEqual({
      byAmount: 44.9,
      byCount: 31,
    });
  });

  it("is null where the backend had nothing to divide", () => {
    expect(rowShares(row([0, 0], [0, 0]))).toEqual({ byAmount: null, byCount: null });
    expect(rowShares(null)).toEqual({ byAmount: null, byCount: null });
  });
});

describe("splitStatus", () => {
  it("allows 5 points either side of the target, as the backend's warning", () => {
    expect(splitStatus(30, 30)).toBe("on-target");
    expect(splitStatus(25, 30)).toBe("on-target");
    expect(splitStatus(35, 30)).toBe("on-target");
    expect(splitStatus(24.9, 30)).toBe("under");
    expect(splitStatus(35.1, 30)).toBe("over");
    expect(splitStatus(null, 30)).toBeNull();
  });
});

describe("splitRowLabel", () => {
  it("names a month row by its month and a branch row by its branch", () => {
    expect(splitRowLabel(row([0, 0], [0, 0], { period: "2026-11" }), "month")).toBe("Nov 2026");
    expect(monthLabel("2026-01")).toBe("Jan 2026");
    expect(monthLabel(null)).toBe("—");
    expect(splitRowLabel(row([0, 0], [0, 0], { branchName: "Welkite" }), "branch")).toBe("Welkite");
    expect(splitRowLabel(row([0, 0], [0, 0]), "branch")).toBe("No branch");
  });
});

describe("track rows", () => {
  it("counts a row without a track as Direct assistance", () => {
    expect(trackOf({})).toBe("DIRECT_ASSISTANCE");
    expect(trackOf({ track: "ECONOMIC_EMPOWERMENT" })).toBe("ECONOMIC_EMPOWERMENT");
  });

  it("patches by assessment, or by whitelist entry for a fast-track row", () => {
    expect(trackPath("/api", { source: "ASSESSMENT", assessmentId: "12" })).toBe("/api/12/track");
    expect(trackPath("/api", { source: "WHITELIST", whitelistEntryId: "7" })).toBe("/api/whitelist/7/track");
  });

  it("explains the 409s of a track change", () => {
    const conflict = (code: string) => new ApiError("x", 409, [], null, code);
    expect(trackChangeProblem(conflict("VERSION_CONFLICT"))).toMatch(/changed this household's pool row/);
    expect(trackChangeProblem(conflict("POOL_ENTRY_DISBURSED"))).toMatch(/already been paid/);
    expect(trackChangeProblem(conflict("POOL_ENTRY_NOT_OPEN"))).toMatch(/no longer waiting/);
    expect(trackChangeProblem(conflict("OTHER"))).toBeNull();
    expect(trackChangeProblem(new ApiError("x", 400, [], null, "VALIDATION_FAILED"))).toBeNull();
  });
});

describe("splitWarningText", () => {
  const warning = (params: Record<string, unknown>, message: string | null = "EE share off target") => [
    { code: "TRACK_SPLIT_OFF_TARGET", message, params },
  ];

  it("is null without the warning", () => {
    expect(splitWarningText([])).toBeNull();
    expect(splitWarningText([{ code: "OTHER", message: "x", params: {} }])).toBeNull();
  });

  it("gives the shares with the basis: pooled households, or the amount paid in a month", () => {
    expect(splitWarningText(warning({ actualEePercent: 22.5, targetEePercent: 30, basis: "COUNT", pooledRows: 40 }))).toBe(
      "EE share 22.5% against the 30% target, by number of households (40 pooled). This doesn't block anything.",
    );
    expect(splitWarningText(warning({ actualEePercent: 41, targetEePercent: 30, basis: "AMOUNT", period: "2026-11" }))).toBe(
      "EE share 41% against the 30% target, by amount paid in Nov 2026. This doesn't block anything.",
    );
  });

  it("falls back to the backend's message, then a plain one", () => {
    expect(splitWarningText(warning({}))).toBe("EE share off target");
    expect(splitWarningText(warning({}, null))).toMatch(/more than 5 points off the target\. This doesn't block/);
  });
});

describe("trackTargetProblem", () => {
  it("takes a whole number from 0 to 100", () => {
    expect(trackTargetProblem("30")).toBeNull();
    expect(trackTargetProblem("0")).toBeNull();
    expect(trackTargetProblem("100")).toBeNull();
    expect(trackTargetProblem("")).toBe("Enter the target share.");
    expect(trackTargetProblem("101")).toMatch(/0 to 100/);
    expect(trackTargetProblem("30.5")).toMatch(/whole number/);
    expect(trackTargetProblem("-1")).toMatch(/whole number/);
  });
});
