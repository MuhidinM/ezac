import type { EconomicEmpowerment } from "@/lib/api/backoffice-types";

/**
 * Section Q, Economic empowerment (RR 25.3, backend answers 7.1–7.3): option
 * values, the field rules and readiness reasons. Pure, so it is unit-tested.
 */

/** Longest text the backend takes in activityTypeOther, skills, businessIdea and supportNeededOther. */
export const EE_TEXT_MAX = 500;

/**
 * The scoring config's `ee_readiness.capital_max_etb` when it has none. The
 * wizard uses this default: the config is read through an ADMIN-only path,
 * and the server checks the configured limit on every save and at submit.
 */
export const DEFAULT_CAPITAL_MAX_ETB = 500_000;

/** Values the web sent before the backend listed its own (7.1), as the backend names them. */
const RENAMED_VALUES: Readonly<Record<string, string>> = {
  small_scale_trading: "small_trading",
  retail_business: "retail",
};

/** An option value as the backend stores it: lower case, with our two old activity names mapped. */
export function eeOptionValue(value: string): string;
export function eeOptionValue(value: string | null | undefined): string | null;
export function eeOptionValue(value: string | null | undefined): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const key = value.trim().toLowerCase();
  return RENAMED_VALUES[key] ?? key;
}

/**
 * The answers with option values in the backend's form. Drafts (and copies
 * kept in this browser) from before 7.1 may hold our old upper-case values.
 */
export function normaliseEconomicEmpowerment(ee: EconomicEmpowerment): EconomicEmpowerment {
  const support = Array.isArray(ee.supportNeeded) ? ee.supportNeeded : [];
  return {
    ...ee,
    activityType: eeOptionValue(ee.activityType),
    preferredMode: eeOptionValue(ee.preferredMode),
    supportNeeded: [...new Set(support.map((value) => eeOptionValue(value)).filter((value): value is string => !!value))],
  };
}

export type EeProblemTexts = {
  readonly tooLong: string;
  readonly capitalAboveZero: string;
  readonly capitalDecimals: string;
  readonly capitalMax: string;
};

type EeField = keyof EconomicEmpowerment;

const TEXT_FIELDS = ["activityTypeOther", "skills", "businessIdea", "supportNeededOther"] as const;

/**
 * What the backend would refuse in these answers as they are typed (7.1):
 * texts over 500 characters, and a capital that is not above 0, has more
 * than 2 decimals or is above the limit. Missing answers are left to the
 * server's check at review (7.2), so a half-filled step isn't all red.
 */
export function economicEmpowermentProblems(
  ee: EconomicEmpowerment,
  texts: EeProblemTexts,
  capitalMaxEtb: number = DEFAULT_CAPITAL_MAX_ETB,
  formatAmount: (value: number) => string = (value) => value.toLocaleString("en"),
): Partial<Record<EeField, string>> {
  const problems: Partial<Record<EeField, string>> = {};
  if (ee.interested !== true) return problems;
  for (const field of TEXT_FIELDS) {
    const value = ee[field];
    if (typeof value === "string" && value.length > EE_TEXT_MAX) {
      problems[field] = texts.tooLong.replace("{max}", String(EE_TEXT_MAX));
    }
  }
  const capital = ee.capitalRequiredEtb;
  if (capital !== null && capital !== undefined) {
    if (!(capital > 0)) problems.capitalRequiredEtb = texts.capitalAboveZero;
    else if (Math.abs(Math.round(capital * 100) - capital * 100) > 1e-6) problems.capitalRequiredEtb = texts.capitalDecimals;
    else if (capital > capitalMaxEtb) problems.capitalRequiredEtb = texts.capitalMax.replace("{max}", formatAmount(capitalMaxEtb));
  }
  return problems;
}

/**
 * The questions the backend requires at submit (7.2), for the asterisks:
 * `interested` when the household has a working-age member; with interest,
 * the activity and "willing to manage", and each "Other" text with its choice.
 */
export function eeRequiredFields(ee: EconomicEmpowerment, workingAgeCount: number | null | undefined): Set<EeField> {
  const required = new Set<EeField>();
  if ((workingAgeCount ?? 0) <= 0) return required;
  required.add("interested");
  if (ee.interested !== true) return required;
  required.add("activityType");
  required.add("willingToManage");
  if (ee.activityType === "other") required.add("activityTypeOther");
  if (ee.supportNeeded.includes("other")) required.add("supportNeededOther");
  return required;
}

// ---- Readiness reasons (7.3) --------------------------------------------------

export type EeReasonTexts = {
  /** By reason code, e.g. NOT_INTERESTED. */
  readonly reasons: Readonly<Record<string, string>>;
  /** By fact, lower case as in the scoring config (`willing_to_manage`). */
  readonly facts: Readonly<Record<string, string>>;
  /** "Missing: {fact}". */
  readonly missing: string;
};

/** "MISSING_SOME_FACT" → "Missing some fact": for a code the dictionary doesn't know. */
export function humaniseCode(code: string): string {
  const words = code.trim().replaceAll("_", " ").toLowerCase();
  return words.replace(/^\w/, (char) => char.toUpperCase());
}

/**
 * One readiness reason in words. The backend sends codes: NOT_INTERESTED,
 * a fact met (WILLING_TO_MANAGE) or a fact READY lacked (MISSING_<FACT>).
 */
export function eeReasonText(code: string, texts: EeReasonTexts): string {
  const key = code.trim().toUpperCase();
  if (texts.reasons[key]) return texts.reasons[key];
  const missing = key.startsWith("MISSING_");
  const fact = texts.facts[(missing ? key.slice("MISSING_".length) : key).toLowerCase()];
  if (fact) return missing ? texts.missing.replace("{fact}", fact) : fact;
  return humaniseCode(code);
}

/** The reason codes as sent, without blanks. */
export function eeReasonCodes(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.filter((reason): reason is string => typeof reason === "string").map((reason) => reason.trim()).filter(Boolean);
}

// ---- EE answers on list and pool rows (7.7, 7.8) -------------------------------

export type EeRowAnswers = {
  eeInterested?: boolean | null;
  eeActivityType?: string | null;
  eePreferredMode?: string | null;
  eeCapitalRequiredEtb?: number | null;
};

/**
 * A row's EE answers on one line: "Agriculture · Group · ETB 15,000", or
 * null when the household isn't interested or there is nothing to show.
 */
export function eeRowSummary(
  row: EeRowAnswers,
  label: { activity: (value: string) => string; mode: (value: string) => string },
  formatAmount: (value: number) => string,
): string | null {
  if (row.eeInterested === false) return null;
  const activity = eeOptionValue(row.eeActivityType);
  const mode = eeOptionValue(row.eePreferredMode);
  const capital = row.eeCapitalRequiredEtb;
  const parts = [
    activity ? label.activity(activity) : null,
    mode ? label.mode(mode) : null,
    typeof capital === "number" && Number.isFinite(capital) && capital > 0 ? formatAmount(capital) : null,
  ].filter((part): part is string => !!part);
  return parts.length ? parts.join(" · ") : null;
}
