import { describe, expect, it } from "vitest";

import { branchRows, eeShare, formatShare, readinessParts, unbranched } from "@/lib/backoffice/ee-report";

describe("eeShare", () => {
  it("is null when nothing is categorised, even though the backend sends 0.0", () => {
    expect(eeShare({ categorised: 0, eePercent: 0 })).toBeNull();
    expect(eeShare(null)).toBeNull();
  });

  it("keeps the backend's percentage otherwise", () => {
    expect(eeShare({ categorised: 120, eePercent: 28.3 })).toBe(28.3);
    expect(eeShare({ categorised: 5, eePercent: 0 })).toBe(0);
    expect(eeShare({ categorised: 5, eePercent: null })).toBeNull();
  });

  it("formats with one decimal or a dash", () => {
    expect(formatShare(28.3)).toBe("28.3%");
    expect(formatShare(0)).toBe("0.0%");
    expect(formatShare(null)).toBe("—");
  });
});

describe("readinessParts", () => {
  it("has no notRated when the ratings add up to interested", () => {
    expect(
      readinessParts({ assessed: 400, interested: 150, notInterested: 230, notAnswered: 20, ready: 60, needsTraining: 55, notSuitable: 35 }),
    ).toEqual({ ready: 60, needsTraining: 55, notSuitable: 35, notRated: 0 });
  });

  it("shows interested households with no rating as notRated", () => {
    expect(
      readinessParts({ assessed: 10, interested: 8, notInterested: 2, notAnswered: 0, ready: 3, needsTraining: 1, notSuitable: 1 }).notRated,
    ).toBe(3);
  });

  it("copes with a missing report", () => {
    expect(readinessParts(undefined)).toEqual({ ready: 0, needsTraining: 0, notSuitable: 0, notRated: 0 });
  });
});

describe("branchRows and unbranched", () => {
  const byBranch = [
    { branchId: "3", branchName: "Adama Branch", economicEmpowerment: 12, directAssistance: 30 },
    { branchId: "5", branchName: "Bishoftu Branch", economicEmpowerment: 22, directAssistance: 56 },
    { branchId: "7", branchName: "Empty", economicEmpowerment: 0, directAssistance: 0 },
    { branchId: null, branchName: null, economicEmpowerment: 1, directAssistance: 0 },
  ];

  it("sorts largest first, names the no-branch row and drops empty rows", () => {
    expect(branchRows(byBranch).map((row) => [row.name, row.total])).toEqual([
      ["Bishoftu Branch", 78],
      ["Adama Branch", 42],
      ["No branch", 1],
    ]);
  });

  it("counts what byBranch misses of categorised", () => {
    expect(unbranched({ categorised: 121, byBranch })).toBe(0);
    expect(unbranched({ categorised: 125, byBranch })).toBe(4);
    expect(unbranched({ categorised: 0, byBranch: [] })).toBe(0);
  });
});
