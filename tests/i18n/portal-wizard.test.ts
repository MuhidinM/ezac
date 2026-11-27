import { describe, expect, it } from "vitest";

import { documentFileProblem, documentLimitProblem } from "@/components/assessment/document-rules";
import { STEPS, fieldLabel, issueText, stepsIn } from "@/lib/backoffice/assessment-steps";
import { emptyHouseholdCounts, householdCountErrors } from "@/lib/backoffice/household-counts";
import en from "@/lib/i18n/dictionaries/en/portal";

/** An "Oromo" copy of the English texts with a few strings changed, to see they are used. */
const om = {
  ...en,
  steps: { ...en.steps, "2": { title: "Maatii", description: "Baay'ina maatii." } },
  householdCounts: { ...en.householdCounts, totalMembers: "Baay'ina maatii", childrenCount: "Ijoollee" },
  fields: { ...en.fields, debt: { ...en.fields.debt, purposes: "Kaayyoo liqii" }, incomeLine: "Galii: {name}" },
  validation: {
    ...en.validation,
    required: "Barbaachisaa",
    numberRange: "Lakkoofsa {min} hanga {max} galchi",
    ageBands: "Ida'amni {sum}; baay'ina maatii ({total}) ta'uu qaba.",
    exceedsBound: "{bound} ({limit}) caaluu hin danda'u",
  },
  documents: { ...en.documents, tooLarge: "Faayilli MB 5 caaluu hin qabu.", tooManyOfType: "Gosa tokkoon {max} ({type})." },
};

describe("steps", () => {
  it("names the steps from the dictionary, in English by default", () => {
    expect(STEPS.map((step) => step.title)).toEqual(Object.values(en.steps).map((step) => step.title));
    const translated = stepsIn(om);
    expect(translated[1]).toMatchObject({ id: 2, title: "Maatii", letters: "D", sections: ["household"] });
    expect(translated).toHaveLength(9);
  });
});

describe("field labels", () => {
  it("reads nested paths, household counts and line fallbacks in the given language", () => {
    expect(fieldLabel("debt.purposes")).toBe("What the debt was for");
    expect(fieldLabel("debt.purposes", om)).toBe("Kaayyoo liqii");
    expect(fieldLabel("household.totalMembers", om)).toBe("Baay'ina maatii");
    expect(fieldLabel("household.members[0].age", om)).toBe("Members (previous form)");
    expect(fieldLabel("income.boatRental", om)).toBe("Galii: boat rental");
    expect(fieldLabel("documents")).toBe("Documents");
    expect(fieldLabel("housing.roofOtherText")).toBe("Other roof type");
    expect(fieldLabel("housing.unknownThing")).toBe("Unknown thing");
  });

  it("says Required in the given language for an empty issue", () => {
    expect(issueText("")).toBe("Required");
    expect(issueText(" ", om.validation.required)).toBe("Barbaachisaa");
    expect(issueText("must be set")).toBe("Must be set");
  });
});

describe("household checks in another language", () => {
  it("translates the browser-side messages", () => {
    const counts = { ...emptyHouseholdCounts(), totalMembers: 60, childrenCount: 2, workingAgeCount: 1, olderPersonsCount: 0, childrenUnder5Count: 5 };
    const errors = householdCountErrors(counts, om);
    expect(errors["household.totalMembers"]).toBe("Lakkoofsa 1 hanga 50 galchi");
    expect(errors["household.childrenUnder5Count"]).toBe("ijoollee (2) caaluu hin danda'u");
  });

  it("keeps English by default", () => {
    const counts = { ...emptyHouseholdCounts(), totalMembers: 3, childrenCount: 1, workingAgeCount: 1, olderPersonsCount: 0 };
    expect(householdCountErrors(counts)["household.ageBands"]).toMatch(/add up to 2; they must add up to the household size \(3\)/);
    expect(householdCountErrors(counts, om)["household.ageBands"]).toBe("Ida'amni 2; baay'ina maatii (3) ta'uu qaba.");
  });
});

describe("document checks in another language", () => {
  it("uses the given texts", () => {
    expect(documentFileProblem({ type: "image/png", size: 6 * 1024 * 1024 }, om.documents)).toBe("Faayilli MB 5 caaluu hin qabu.");
    const photos = Array.from({ length: 10 }, () => ({ documentType: "photo" }));
    expect(documentLimitProblem(photos, "photo", "Suuraa", om.documents)).toBe("Gosa tokkoon 10 (suuraa).");
  });
});
