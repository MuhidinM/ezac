import { describe, expect, it } from "vitest";

import { branchCodeProblem, maskBranchCode, suggestBranchCode } from "@/lib/branches/branch-code";

describe("maskBranchCode", () => {
  it("keeps up to four uppercase letters", () => {
    expect(maskBranchCode("wlk")).toBe("WLK");
    expect(maskBranchCode("a-d 1a.m")).toBe("ADAM");
    expect(maskBranchCode("adamas")).toBe("ADAM");
    expect(maskBranchCode("")).toBe("");
  });
});

describe("branchCodeProblem", () => {
  it("accepts 2 to 4 letters in any case", () => {
    expect(branchCodeProblem("AD")).toBeNull();
    expect(branchCodeProblem("wlk")).toBeNull();
    expect(branchCodeProblem(" ADAM ")).toBeNull();
  });

  it("refuses empty, short, long or non-letter codes", () => {
    expect(branchCodeProblem("")).toMatch(/Enter/);
    expect(branchCodeProblem(null)).toMatch(/Enter/);
    expect(branchCodeProblem("A")).toMatch(/2 to 4 letters/);
    expect(branchCodeProblem("ADAMA")).toMatch(/2 to 4 letters/);
    expect(branchCodeProblem("AD1")).toMatch(/2 to 4 letters/);
    expect(branchCodeProblem("A D")).toMatch(/2 to 4 letters/);
  });
});

describe("suggestBranchCode", () => {
  it("takes the first three letters of the name", () => {
    expect(suggestBranchCode("Adama Branch")).toBe("ADA");
    expect(suggestBranchCode("Wolkite")).toBe("WOL");
    expect(suggestBranchCode("Ab")).toBe("AB");
    expect(suggestBranchCode("7")).toBe("");
  });
});
