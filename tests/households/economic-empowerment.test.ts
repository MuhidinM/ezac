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
import {
  DEFAULT_CAPITAL_MAX_ETB,
  EE_TEXT_MAX,
  economicEmpowermentProblems,
  eeOptionValue,
  eeReasonCodes,
  eeReasonText,
  eeRequiredFields,
  eeRowSummary,
  humaniseCode,
  normaliseEconomicEmpowerment,
} from "@/lib/backoffice/economic-empowerment";
import { EE_ACTIVITY_TYPE, EE_PREFERRED_MODE, EE_SUPPORT_NEEDED } from "@/lib/backoffice/options";
import portal from "@/lib/i18n/dictionaries/en/portal";

const filled = {
  ...emptyEconomicEmpowerment(),
  interested: true,
  activityType: "other",
  activityTypeOther: "Beekeeping",
  hasBusinessIdea: true,
  businessIdea: "Sell honey at the market",
  capitalRequiredEtb: 15_000,
  preferredMode: "group",
  supportNeeded: ["capital", "other"],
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
      activityType: "agriculture",
      hasBusinessIdea: false,
      supportNeeded: ["capital"],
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
  it("reads the readiness and its reason codes", () => {
    expect(
      eeReadinessOf({
        eeReadiness: "NEEDS_TRAINING",
        eeReadinessReasons: ["WILLING_TO_TRAIN", "MISSING_CAPITAL_ENTERED", " "],
      }),
    ).toEqual({ readiness: "NEEDS_TRAINING", reasons: ["WILLING_TO_TRAIN", "MISSING_CAPITAL_ENTERED"] });
  });

  it("is null before the backend sets it at submit", () => {
    expect(eeReadinessOf({})).toBeNull();
    expect(eeReadinessOf({ eeReadiness: null, eeReadinessReasons: ["x"] })).toBeNull();
  });
});

describe("old option values in a draft", () => {
  it("are lower-cased, with our two old activity names mapped to the backend's", () => {
    const draft = draftFromAssessment({
      id: "3",
      status: "DRAFT",
      economicEmpowerment: {
        ...emptyEconomicEmpowerment(),
        interested: true,
        activityType: "SMALL_SCALE_TRADING",
        preferredMode: "GROUP",
        supportNeeded: ["CAPITAL", "WORKING_SPACE", "capital"],
      },
    });
    expect(draft.economicEmpowerment).toMatchObject({
      activityType: "small_trading",
      preferredMode: "group",
      supportNeeded: ["capital", "working_space"],
    });
    expect(normaliseEconomicEmpowerment({ ...filled, activityType: "RETAIL_BUSINESS" }).activityType).toBe("retail");
    expect(eeOptionValue("Agriculture")).toBe("agriculture");
    expect(eeOptionValue(" ")).toBeNull();
  });

  it("match the option lists", () => {
    expect(EE_ACTIVITY_TYPE.map((option) => option.value)).toEqual([
      "small_trading",
      "agriculture",
      "livestock_poultry",
      "food_processing",
      "tailoring_handicrafts",
      "retail",
      "repair_services",
      "digital_services",
      "other",
    ]);
    expect(EE_PREFERRED_MODE.map((option) => option.value)).toEqual(["individual", "group"]);
    expect(EE_SUPPORT_NEEDED.map((option) => option.value)).toEqual(["capital", "equipment", "training", "working_space", "other"]);
  });
});

const texts = portal.empowerment;

describe("economicEmpowermentProblems", () => {
  it("refuses texts over 500 characters", () => {
    const long = "x".repeat(EE_TEXT_MAX + 1);
    expect(economicEmpowermentProblems({ ...filled, skills: long, businessIdea: "x".repeat(EE_TEXT_MAX) }, texts)).toEqual({
      skills: "Keep this to 500 characters or fewer.",
    });
  });

  it("wants a capital above 0, with at most 2 decimals, up to the limit", () => {
    const capital = (value: number, max?: number) =>
      economicEmpowermentProblems({ ...filled, capitalRequiredEtb: value }, texts, max).capitalRequiredEtb;
    expect(capital(0)).toMatch(/above 0/);
    expect(capital(-5)).toMatch(/above 0/);
    expect(capital(10.125)).toMatch(/2 decimals/);
    expect(capital(10.12)).toBeUndefined();
    expect(capital(0.1 + 0.2)).toBeUndefined();
    expect(capital(DEFAULT_CAPITAL_MAX_ETB)).toBeUndefined();
    expect(capital(DEFAULT_CAPITAL_MAX_ETB + 1)).toBe("Can't be more than 500,000 ETB.");
    expect(capital(20_000, 10_000)).toBe("Can't be more than 10,000 ETB.");
    expect(economicEmpowermentProblems({ ...filled, capitalRequiredEtb: null }, texts)).toEqual({});
  });

  it("has nothing to say when the household isn't interested", () => {
    expect(economicEmpowermentProblems({ ...emptyEconomicEmpowerment(), interested: false, capitalRequiredEtb: -1 }, texts)).toEqual({});
  });
});

describe("eeRequiredFields", () => {
  it("asks for interest only with a working-age member", () => {
    expect([...eeRequiredFields(emptyEconomicEmpowerment(), 0)]).toEqual([]);
    expect([...eeRequiredFields(emptyEconomicEmpowerment(), 2)]).toEqual(["interested"]);
  });

  it("asks for the activity, managing and each chosen Other text when interested", () => {
    const plain = { ...filled, activityType: "agriculture", supportNeeded: ["capital"] };
    expect([...eeRequiredFields(plain, 1)].sort()).toEqual(["activityType", "interested", "willingToManage"]);
    expect([...eeRequiredFields(filled, 1)].sort()).toEqual([
      "activityType",
      "activityTypeOther",
      "interested",
      "supportNeededOther",
      "willingToManage",
    ]);
  });
});

describe("eeReasonText", () => {
  const reasons = portal.eeReadiness;

  it("puts known codes, facts and missing facts in words", () => {
    expect(eeReasonText("NOT_INTERESTED", reasons)).toBe("Not interested in a programme");
    expect(eeReasonText("WILLING_TO_MANAGE", reasons)).toBe("Willing and able to manage");
    expect(eeReasonText("MISSING_CAPITAL_ENTERED", reasons)).toBe("Missing: Capital required entered");
  });

  it("humanises a code it doesn't know", () => {
    expect(eeReasonText("MISSING_SOMETHING_NEW", reasons)).toBe("Missing something new");
    expect(humaniseCode("NEW_FACT")).toBe("New fact");
  });

  it("keeps only string codes", () => {
    expect(eeReasonCodes(["A", 3, null, " B ", ""])).toEqual(["A", "B"]);
    expect(eeReasonCodes(null)).toEqual([]);
  });
});

describe("eeRowSummary", () => {
  const label = { activity: (value: string) => `A:${value}`, mode: (value: string) => `M:${value}` };
  const amount = (value: number) => `ETB ${value}`;

  it("puts a row's EE answers on one line, with old values normalised", () => {
    expect(
      eeRowSummary({ eeInterested: true, eeActivityType: "RETAIL_BUSINESS", eePreferredMode: "group", eeCapitalRequiredEtb: 1500 }, label, amount),
    ).toBe("A:retail · M:group · ETB 1500");
    expect(eeRowSummary({ eeActivityType: "agriculture" }, label, amount)).toBe("A:agriculture");
  });

  it("is null when not interested or empty", () => {
    expect(eeRowSummary({ eeInterested: false, eeActivityType: "agriculture" }, label, amount)).toBeNull();
    expect(eeRowSummary({}, label, amount)).toBeNull();
  });
});
