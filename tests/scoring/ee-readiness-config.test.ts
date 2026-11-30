import { describe, expect, it } from "vitest";

import { describeScoringPaths, eeReadinessFieldName, groupSchema, validateScoring } from "@/components/scoring/scoring-schema";
import {
  DEFAULT_EE_READINESS,
  eeGroupFacts,
  eeReadinessProblems,
  eeRuleText,
  hasEeReadiness,
  readEeReadiness,
  requiredFacts,
  withEeReadiness,
} from "@/lib/backoffice/ee-readiness-config";
import type { ScoringSchema } from "@/lib/backoffice/scoring-config";

const stored = {
  sections: { income: { zero: 10 } },
  ee_readiness: {
    capital_max_etb: 300_000,
    ready: { willing_to_manage: 1, capital_entered: 0, has_workspace: 1 },
    needs_training: { willing_to_train: 1 },
  },
};

const schema: ScoringSchema = {
  fields: [
    { path: "sections.income.zero", type: "integer", label: "No income", section: "income" },
    { path: "ee_readiness.capital_max_etb", type: "number", label: "Capital", section: "ee_readiness", rule: "Above 0" },
    { path: "ee_readiness.ready.willing_to_manage", type: "integer", label: "x", section: "ee_readiness", rule: "0 or 1" },
    { path: "ee_readiness.ready.has_experience", type: "integer", label: "x", section: "ee_readiness" },
    { path: "ee_readiness.needs_training.willing_to_train", type: "integer", label: "x", section: "ee_readiness" },
  ],
  rules: [],
};

describe("readEeReadiness", () => {
  it("uses the backend's defaults for a config without the block", () => {
    expect(hasEeReadiness({ sections: {} })).toBe(false);
    expect(readEeReadiness({ sections: {} })).toEqual(DEFAULT_EE_READINESS);
  });

  it("reads the stored block, with the facts it stores", () => {
    expect(readEeReadiness(stored)).toEqual(stored.ee_readiness);
    expect(requiredFacts(readEeReadiness(stored), "ready")).toEqual(["willing_to_manage", "has_workspace"]);
  });

  it("takes the facts from the schema when it lists them; a missing one reads as off", () => {
    expect(eeGroupFacts("ready", stored, schema)).toEqual(["willing_to_manage", "has_experience"]);
    expect(readEeReadiness(stored, schema).ready).toEqual({ willing_to_manage: 1, has_experience: 0 });
    expect(eeRuleText(schema, "ee_readiness.ready.willing_to_manage")).toBe("0 or 1");
    expect(eeRuleText(schema, "ee_readiness.ready.has_experience")).toBeNull();
  });
});

describe("withEeReadiness", () => {
  it("writes the whole block, so a config without one gets the defaults plus the change", () => {
    const next = withEeReadiness({ sections: {} }, { group: "ready", fact: "has_workspace", value: 1 });
    expect(next.ee_readiness).toEqual({
      ...DEFAULT_EE_READINESS,
      ready: { ...DEFAULT_EE_READINESS.ready, has_workspace: 1 },
    });
    expect(next.sections).toEqual({});
  });

  it("changes the capital limit and keeps everything else", () => {
    const next = withEeReadiness(stored, { capital_max_etb: 250_000 });
    expect(next.ee_readiness).toEqual({ ...stored.ee_readiness, capital_max_etb: 250_000 });
    expect(next.sections).toBe(stored.sections);
  });
});

describe("eeReadinessProblems", () => {
  it("wants flags of 0 or 1 and a capital limit above 0", () => {
    expect(eeReadinessProblems(DEFAULT_EE_READINESS)).toEqual([]);
    const bad = readEeReadiness({ ee_readiness: { capital_max_etb: 0, ready: { willing_to_manage: 2 }, needs_training: {} } });
    expect(eeReadinessProblems(bad)).toEqual([
      "Economic empowerment readiness: the capital limit must be above 0.",
      "Economic empowerment readiness: Willing and able to manage must be on or off (1 or 0).",
    ]);
    expect(eeReadinessProblems({ ...DEFAULT_EE_READINESS, capital_max_etb: Number.NaN })).toHaveLength(1);
  });
});

describe("the readiness rules in the section designer", () => {
  it("are left out of the sections and the score checks", () => {
    const groups = groupSchema(schema);
    expect(groups.sections.map((section) => section.key)).toEqual(["income"]);
    expect(validateScoring(schema, stored)).toEqual([]);
  });

  it("get plain names in server messages", () => {
    expect(eeReadinessFieldName("ee_readiness.ready.capital_entered")).toBe("Capital required entered (EE readiness, Ready)");
    expect(describeScoringPaths(schema, "ee_readiness.needs_training.foo is not a known setting")).toBe(
      "Foo (EE readiness, Needs training) is not a known setting",
    );
  });
});
