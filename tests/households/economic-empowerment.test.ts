import { describe, expect, it } from "vitest";

import {
  REVIEW_STEP,
  STEPS,
  draftFromAssessment,
  economicEmpowermentAfter,
  eeReadinessOf,
  emptyEconomicEmpowerment,
  firstIncompleteStep,
  notRequiredSections,
  stepBody,
  stepForField,
} from "@/lib/backoffice/assessment-steps";

const filled = {
  ...emptyEconomicEmpowerment(),
  interested: true,
  activityType: "OTHER",
  activityTypeOther: "Beekeeping",
  hasBusinessIdea: true,
  businessIdea: "Sell honey at the market",
  capitalRequiredEtb: 15_000,
  preferredMode: "GROUP",
  supportNeeded: ["CAPITAL", "OTHER"],
  supportNeededOther: "Hives",
};

describe("economic empowerment step", () => {
  it("comes just before review & submit, which stays last", () => {
    expect(STEPS.at(-1)?.id).toBe(REVIEW_STEP);
    const ee = STEPS.find((step) => step.sections.includes("economicEmpowerment"));
    expect(ee?.id).toBe(REVIEW_STEP - 1);
    expect(ee?.letters).toBe("Q");
    expect(stepForField("economicEmpowerment.activityType")).toBe(REVIEW_STEP - 1);
    expect(stepForField("documents")).toBe(7);
    expect(stepForField("unknown.field")).toBe(REVIEW_STEP);
  });

  it("is needed only when the household has working-age members", () => {
    expect(notRequiredSections({ workingAgeCount: 0 })).toEqual(["economicEmpowerment"]);
    expect(notRequiredSections({ workingAgeCount: 2 })).toEqual([]);
    expect(notRequiredSections({ workingAgeCount: null })).toEqual([]);

    const everythingElse = Object.fromEntries(
      STEPS.flatMap((step) => step.sections).map((section) => [section, section !== "economicEmpowerment"]),
    );
    expect(firstIncompleteStep(everythingElse)).toBe(REVIEW_STEP - 1);
    expect(firstIncompleteStep(everythingElse, ["economicEmpowerment"])).toBe(REVIEW_STEP);
  });

  it("clears Q2–Q12 when the household isn't interested", () => {
    expect(economicEmpowermentAfter(filled, { interested: false })).toEqual({
      ...emptyEconomicEmpowerment(),
      interested: false,
    });
  });

  it("clears each follow-up text when its question no longer asks for it", () => {
    const next = economicEmpowermentAfter(filled, {
      activityType: "AGRICULTURE",
      hasBusinessIdea: false,
      supportNeeded: ["CAPITAL"],
    });
    expect(next).toMatchObject({ activityTypeOther: null, businessIdea: null, supportNeededOther: null });
    expect(economicEmpowermentAfter(filled, { skills: "Sewing" })).toEqual({ ...filled, skills: "Sewing" });
  });

  it("fills the section in the draft and sends it with its step", () => {
    const draft = draftFromAssessment({ id: "3", status: "DRAFT" });
    expect(draft.economicEmpowerment).toEqual(emptyEconomicEmpowerment());
    draft.economicEmpowerment = filled;
    expect(stepBody(8, draft, 4)).toEqual({ economicEmpowerment: filled, version: 4 });
  });
});

describe("eeReadinessOf", () => {
  it("reads the readiness and its reasons as text", () => {
    expect(
      eeReadinessOf({
        eeReadiness: "NEEDS_TRAINING",
        eeReadinessReasons: ["No previous experience", { code: "NO_WORKSPACE", message: "No workspace" }, { code: "X" }, " "],
      }),
    ).toEqual({ readiness: "NEEDS_TRAINING", reasons: ["No previous experience", "No workspace", "X"] });
  });

  it("is null before the backend sets it at submit", () => {
    expect(eeReadinessOf({})).toBeNull();
    expect(eeReadinessOf({ eeReadiness: null, eeReadinessReasons: ["x"] })).toBeNull();
  });
});
