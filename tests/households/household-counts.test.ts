import { describe, expect, it } from "vitest";

import type { HouseholdCounts } from "@/lib/api/backoffice-types";
import {
  draftFromAssessment,
  fieldLabel,
  hasSchoolAgeChildren,
  stepBody,
  type AssessmentDetail,
} from "@/lib/backoffice/assessment-steps";
import {
  AGE_BANDS_ERROR,
  countsFromRecord,
  emptyHouseholdCounts,
  householdCountErrors,
} from "@/lib/backoffice/household-counts";

function counts(extra: Partial<HouseholdCounts>): HouseholdCounts {
  return { ...emptyHouseholdCounts(), ...extra };
}

const valid = counts({
  totalMembers: 5,
  childrenCount: 3,
  workingAgeCount: 2,
  olderPersonsCount: 0,
  schoolAgeChildrenCount: 2,
  childrenUnder5Count: 1,
  schoolAgeInSchoolCount: 2,
  disabledCount: 1,
});

describe("householdCountErrors", () => {
  it("accepts a household whose bands add up and whose sub-counts fit", () => {
    expect(householdCountErrors(valid)).toEqual({});
    expect(householdCountErrors(emptyHouseholdCounts())).toEqual({});
  });

  it("says when the age bands don't add up to the household size (AGE_BANDS_DO_NOT_SUM)", () => {
    expect(householdCountErrors({ ...valid, olderPersonsCount: 1 })[AGE_BANDS_ERROR]).toMatch(/add up to 6.*\(5\)/);
    // Already over the size before every band is filled in.
    expect(householdCountErrors(counts({ totalMembers: 2, childrenCount: 3 }))[AGE_BANDS_ERROR]).toBeDefined();
    // Not yet complete and still under: no message yet.
    expect(householdCountErrors(counts({ totalMembers: 5, childrenCount: 3 }))[AGE_BANDS_ERROR]).toBeUndefined();
  });

  it("keeps sub-counts within their band (SUBCOUNT_EXCEEDS_BAND) and the household size", () => {
    const errors = householdCountErrors({
      ...valid,
      childrenUnder5Count: 4,
      schoolAgeInSchoolCount: 3,
      disabledCount: 6,
      schoolAgeChildrenCount: 2,
    });
    expect(errors["household.childrenUnder5Count"]).toMatch(/children \(0–17\) \(3\)/);
    expect(errors["household.schoolAgeInSchoolCount"]).toMatch(/school-age children \(7–18\) \(2\)/);
    expect(errors["household.disabledCount"]).toMatch(/household size \(5\)/);
  });

  it("checks ranges and whole numbers", () => {
    expect(householdCountErrors(counts({ totalMembers: 0 }))["household.totalMembers"]).toMatch(/1 to 50/);
    expect(householdCountErrors(counts({ totalMembers: 51 }))["household.totalMembers"]).toMatch(/1 to 50/);
    expect(householdCountErrors(counts({ childrenCount: 1.5 }))["household.childrenCount"]).toMatch(/whole number/);
    expect(householdCountErrors(counts({ membersMonthlyIncome: -1 }))["household.membersMonthlyIncome"]).toBeDefined();
  });
});

describe("countsFromRecord", () => {
  it("reads the counts, falling back to the summary of a record from the member list", () => {
    const fromCounts = countsFromRecord({ totalMembers: 4, childrenCount: 2, source: "COUNTS" });
    expect(fromCounts.totalMembers).toBe(4);
    expect(fromCounts.olderPersonsCount).toBeNull();

    const fromMembers = countsFromRecord({ source: "MEMBERS", summary: { totalMembers: 3, workingAgeCount: 2 } });
    expect(fromMembers).toMatchObject({ totalMembers: 3, workingAgeCount: 2, childrenCount: null });
  });
});

describe("household section in the draft", () => {
  const assessment = (household: AssessmentDetail["household"]): AssessmentDetail => ({
    id: "5",
    status: "DRAFT",
    household,
  });

  it("sends the counts and female-headed answer, never the old member list", () => {
    const draft = draftFromAssessment(
      assessment({
        ...valid,
        femaleHeadedHousehold: true,
        source: "MEMBERS",
        members: [{ name: "A", sex: "female", age: 30, relationship: "self" } as never],
        summary: { dependencyRatio: 1.5 },
      }),
    );
    const body = stepBody(2, draft, 7) as { household: Record<string, unknown>; version: number };
    expect(body.household).toEqual({ ...valid, femaleHeadedHousehold: true });
    expect(body.household).not.toHaveProperty("members");
    expect(body.version).toBe(7);
  });

  it("shows Education only when there are school-age children, and skips it otherwise", () => {
    expect(hasSchoolAgeChildren({ schoolAgeChildrenCount: 2 })).toBe(true);
    expect(hasSchoolAgeChildren({ schoolAgeChildrenCount: 0 })).toBe(false);
    expect(hasSchoolAgeChildren({ schoolAgeChildrenCount: null })).toBe(false);

    const none = draftFromAssessment(assessment({ schoolAgeChildrenCount: 0 }));
    expect(stepBody(5, none)).not.toHaveProperty("education");
    const some = draftFromAssessment(assessment({ schoolAgeChildrenCount: 1 }));
    expect(stepBody(5, some)).toHaveProperty("education");
  });

  it("names the count fields in error lists", () => {
    expect(fieldLabel("household.childrenCount")).toBe("Children (0–17)");
    expect(fieldLabel("household.members[1].age")).toBe("Members (previous form)");
  });
});
