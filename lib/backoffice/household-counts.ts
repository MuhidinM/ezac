import type { HouseholdCounts, HouseholdRecord } from "@/lib/api/backoffice-types";

/**
 * Section D as counts (RR 25.2): the fields, their names, and the checks the
 * backend makes, so the officer sees a problem before the save is refused.
 */

export type HouseholdCountKey = Exclude<keyof HouseholdCounts, "membersMonthlyIncome">;

/** Plain names, also used for error paths like `household.childrenCount`. */
export const HOUSEHOLD_COUNT_LABELS: Record<keyof HouseholdCounts, string> = {
  totalMembers: "Household size",
  childrenCount: "Children (0–17)",
  workingAgeCount: "Working age (18–59)",
  olderPersonsCount: "Older persons (60+)",
  schoolAgeChildrenCount: "School-age children (7–18)",
  childrenUnder5Count: "Children under 5",
  schoolAgeInSchoolCount: "School-age children in school",
  earnersCount: "Members with an income",
  disabledCount: "Members with a disability",
  chronicallyIllCount: "Members with a chronic illness",
  pregnantLactatingCount: "Pregnant or lactating women",
  membersMonthlyIncome: "Members' total monthly income",
};

export const HOUSEHOLD_COUNT_KEYS = Object.keys(HOUSEHOLD_COUNT_LABELS).filter(
  (key) => key !== "membersMonthlyIncome",
) as HouseholdCountKey[];

/** The age bands that must add up to the household size. */
export const AGE_BANDS = ["childrenCount", "workingAgeCount", "olderPersonsCount"] as const;

/** Most people a household can have, and the most for any count. */
export const MAX_COUNT = 50;

export function emptyHouseholdCounts(): HouseholdCounts {
  return {
    totalMembers: null,
    childrenCount: null,
    workingAgeCount: null,
    olderPersonsCount: null,
    schoolAgeChildrenCount: null,
    childrenUnder5Count: null,
    schoolAgeInSchoolCount: null,
    earnersCount: null,
    disabledCount: null,
    chronicallyIllCount: null,
    pregnantLactatingCount: null,
    membersMonthlyIncome: null,
  };
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * The counts of a stored household. A record from the member list (source
 * MEMBERS) may carry its counts only in `summary`, which uses the same names.
 */
export function countsFromRecord(household: HouseholdRecord | null | undefined): HouseholdCounts {
  const counts = emptyHouseholdCounts();
  const summary = household?.summary ?? {};
  for (const key of Object.keys(counts) as (keyof HouseholdCounts)[]) {
    counts[key] = numberOrNull(household?.[key]) ?? numberOrNull(summary[key]);
  }
  return counts;
}

/** The parent count a sub-count can't exceed (SUBCOUNT_EXCEEDS_BAND, or "≤ total"). */
const BOUNDS: Partial<Record<HouseholdCountKey, HouseholdCountKey>> = {
  schoolAgeChildrenCount: "totalMembers",
  childrenUnder5Count: "childrenCount",
  schoolAgeInSchoolCount: "schoolAgeChildrenCount",
  // The contract says "≤ their band" without naming one for earners: anyone in the household can earn.
  earnersCount: "totalMembers",
  disabledCount: "totalMembers",
  chronicallyIllCount: "totalMembers",
  pregnantLactatingCount: "totalMembers",
};

/** Error path for the age bands as a group (AGE_BANDS_DO_NOT_SUM). */
export const AGE_BANDS_ERROR = "household.ageBands";

/**
 * The problems the backend would refuse, by error path: whole numbers in
 * range, the age bands adding up to the household size, and sub-counts
 * within their band. Empty answers are left to the submit check.
 */
export function householdCountErrors(counts: HouseholdCounts): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const key of HOUSEHOLD_COUNT_KEYS) {
    const value = counts[key];
    if (value === null) continue;
    const min = key === "totalMembers" ? 1 : 0;
    if (!Number.isInteger(value)) errors[`household.${key}`] = "Enter a whole number";
    else if (value < min || value > MAX_COUNT) errors[`household.${key}`] = `Enter a number from ${min} to ${MAX_COUNT}`;
  }
  if (counts.membersMonthlyIncome !== null && counts.membersMonthlyIncome < 0) {
    errors["household.membersMonthlyIncome"] = "Can't be negative";
  }

  const total = counts.totalMembers;
  const bands = AGE_BANDS.map((key) => counts[key]);
  const sum = bands.reduce<number>((acc, value) => acc + (value ?? 0), 0);
  const allBands = bands.every((value) => value !== null);
  if (total !== null && ((allBands && sum !== total) || sum > total)) {
    errors[AGE_BANDS_ERROR] =
      `Children, working-age and older persons add up to ${sum}; they must add up to the household size (${total}).`;
  }

  for (const [key, bound] of Object.entries(BOUNDS) as [HouseholdCountKey, HouseholdCountKey][]) {
    const value = counts[key];
    const limit = counts[bound];
    if (value === null || limit === null || errors[`household.${key}`]) continue;
    if (value > limit) {
      errors[`household.${key}`] = `Can't be more than ${HOUSEHOLD_COUNT_LABELS[bound].toLowerCase()} (${limit})`;
    }
  }
  return errors;
}
