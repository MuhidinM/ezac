import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api/errors";
import {
  eeShare,
  rowShares,
  splitRowLabel,
  splitStatus,
  splitWarningText,
  trackChangeProblem,
  trackOf,
  trackPath,
  trackTargetProblem,
} from "@/lib/zakat/track";

const row = (ee: [number, number], direct: [number, number], extra = {}) => ({
  ee: { count: ee[0], amountEtb: ee[1] },
  direct: { count: direct[0], amountEtb: direct[1] },
  ...extra,
});

describe("eeShare", () => {
  it("is EE's share of the whole, to one decimal", () => {
    expect(eeShare(30, 70)).toBe(30);
    expect(eeShare(1, 2)).toBe(33.3);
    expect(eeShare(0, 50)).toBe(0);
    expect(eeShare(50, 0)).toBe(100);
  });

  it("is null when there is nothing, and ignores negatives", () => {
    expect(eeShare(0, 0)).toBeNull();
    expect(eeShare(-5, 0)).toBeNull();
  });
});

describe("rowShares", () => {
  it("works the shares out by amount and by count", () => {
    expect(rowShares(row([3, 45_000], [7, 55_000]))).toEqual({ byAmount: 45, byCount: 30 });
  });

  it("prefers the backend's figures when it sent them", () => {
    expect(rowShares(row([3, 45_000], [7, 55_000], { eePercentByAmount: 44.9, eePercentByCount: 31 }))).toEqual({
      byAmount: 44.9,
      byCount: 31,
    });
  });

  it("is null with no paid payouts, even when the backend sends 0", () => {
    expect(rowShares(row([0, 0], [0, 0], { eePercentByAmount: 0, eePercentByCount: 0 }))).toEqual({ byAmount: null, byCount: null });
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
    expect(splitRowLabel(row([0, 0], [0, 0], { month: "2026-11" }), "month")).toBe("Nov 2026");
    expect(splitRowLabel(row([0, 0], [0, 0], { period: "2026-01-01" }), "month")).toBe("Jan 2026");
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
  it("is null without the warning", () => {
    expect(splitWarningText([])).toBeNull();
    expect(splitWarningText([{ code: "OTHER", message: "x", details: {} }])).toBeNull();
  });

  it("uses the backend's message, or a plain one with the figures it sent", () => {
    expect(splitWarningText([{ code: "TRACK_SPLIT_OFF_TARGET", message: "Off by 12 points", details: {} }])).toBe("Off by 12 points");
    expect(
      splitWarningText([{ code: "TRACK_SPLIT_OFF_TARGET", message: null, details: { eePercent: 18, targetEePercent: 30 } }]),
    ).toMatch(/now 18%, target 30%/);
    expect(splitWarningText([{ code: "TRACK_SPLIT_OFF_TARGET", message: null, details: {} }])).toMatch(/more than 5 points off the target\./);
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
