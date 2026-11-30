/**
 * Checks for list filters that the backend would accept but that can never
 * match anything (a reversed range). The list shows the problem next to the
 * field and leaves the range out of the request until it is fixed, instead
 * of silently showing "Nothing matches".
 */

import { EE_ACTIVITY_TYPE, EE_PREFERRED_MODE, EE_READINESS } from "@/lib/backoffice/options";

function wholeNumber(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  const number = Number(text);
  return Number.isFinite(number) ? number : NaN;
}

/** Why a min/max score pair can't be used, or null when it can (blank sides are fine). */
export function scoreRangeProblem(min: string, max: string, scoreMax?: number | null): string | null {
  const low = wholeNumber(min);
  const high = wholeNumber(max);
  if (Number.isNaN(low) || Number.isNaN(high)) return "Enter the scores as numbers.";
  if ((low !== null && low < 0) || (high !== null && high < 0)) return "Scores can't be below 0.";
  if (scoreMax != null && ((low !== null && low > scoreMax) || (high !== null && high > scoreMax))) {
    return `Scores go up to ${scoreMax}.`;
  }
  if (low !== null && high !== null && low > high) return "The minimum is higher than the maximum.";
  return null;
}

/** Why a from/to date pair (yyyy-mm-dd) can't be used, or null when it can. */
export function dateRangeProblem(from: string, to: string): string | null {
  if (from && to && from > to) return "The start date is after the end date.";
  return null;
}

/**
 * Economic empowerment filters (RR 25.3) on the Assessments and Pool lists
 * and their CSV exports. They live in the URL like the other filters; the
 * names are the backend's query parameters, the values its lower-case option
 * keys (answer 7.9). The households list takes only HOUSEHOLD_EE_FILTER_KEYS.
 */
export const EE_FILTER_DEFAULTS = {
  eeInterested: "",
  eeReadiness: "",
  eeActivityType: "",
  eePreferredMode: "",
  eeCapitalMin: "",
  eeCapitalMax: "",
};

export type EeFilterState = typeof EE_FILTER_DEFAULTS;

export const EE_FILTER_KEYS = Object.keys(EE_FILTER_DEFAULTS) as (keyof EeFilterState)[];

/** The households list (GET /beneficiaries) filters by interest and readiness only (answer 7.9). */
export const HOUSEHOLD_EE_FILTER_KEYS = ["eeInterested", "eeReadiness"] as const satisfies readonly (keyof EeFilterState)[];

export type HouseholdEeFilterState = Pick<EeFilterState, (typeof HOUSEHOLD_EE_FILTER_KEYS)[number]>;

export const HOUSEHOLD_EE_FILTER_DEFAULTS: HouseholdEeFilterState = { eeInterested: "", eeReadiness: "" };

/** Values a hand-edited URL may select (useListState `allowed`). */
export const EE_FILTER_ALLOWED = {
  eeInterested: ["", "true", "false"],
  eeReadiness: ["", ...EE_READINESS.map((option) => option.value)],
  eeActivityType: ["", ...EE_ACTIVITY_TYPE.map((option) => option.value)],
  eePreferredMode: ["", ...EE_PREFERRED_MODE.map((option) => option.value)],
};

export const HOUSEHOLD_EE_FILTER_ALLOWED = {
  eeInterested: EE_FILTER_ALLOWED.eeInterested,
  eeReadiness: EE_FILTER_ALLOWED.eeReadiness,
};

/** "Export EE candidates": households interested in economic empowerment. */
export const EE_CANDIDATES: Partial<HouseholdEeFilterState> = { eeInterested: "true" };

/** Why a min/max capital pair (ETB) can't be used, or null when it can (blank sides are fine). */
export function capitalRangeProblem(min: string, max: string): string | null {
  const low = wholeNumber(min);
  const high = wholeNumber(max);
  if (Number.isNaN(low) || Number.isNaN(high)) return "Enter the amounts as numbers.";
  if ((low !== null && low < 0) || (high !== null && high < 0)) return "Amounts can't be below 0.";
  if (low !== null && high !== null && low > high) return "The minimum is higher than the maximum.";
  return null;
}

/**
 * Adds the set EE filters to `params`. A capital range that can't match is
 * left out until it is fixed (the field shows capitalRangeProblem). With only
 * the households' two filters in `state`, only those are sent.
 */
export function applyEeFilters(params: URLSearchParams, state: Partial<EeFilterState>): URLSearchParams {
  const capitalOk = !capitalRangeProblem(state.eeCapitalMin ?? "", state.eeCapitalMax ?? "");
  for (const key of EE_FILTER_KEYS) {
    const value = (state[key] ?? "").trim();
    if (!value) continue;
    if ((key === "eeCapitalMin" || key === "eeCapitalMax") && !capitalOk) continue;
    params.set(key, value);
  }
  return params;
}

/** How many EE filters are set, for the count on the Filters button. */
export function activeEeFilters(state: Partial<EeFilterState>): number {
  return EE_FILTER_KEYS.filter((key) => (state[key] ?? "").trim()).length;
}
