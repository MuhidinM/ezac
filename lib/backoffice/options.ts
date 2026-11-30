import portal from "@/lib/i18n/dictionaries/en/portal";

/**
 * Fixed option keys from the means-testing API (FRONTEND-API-GUIDE §9) with
 * their English labels. Keys never change; labels are ours to translate. The
 * labels live in the portal dictionary (lib/i18n/dictionaries/<lang>/portal.ts,
 * `options`), keyed by the stored code; translated lists come from
 * usePortalT().options, built by optionLists() below.
 */

export type Option = { value: string; label: string };

/** Label lists by name, as the portal dictionary has them. */
export type OptionListName = keyof typeof portal.options;
export type OptionLists = Record<OptionListName, Option[]>;

function options(entries: Readonly<Record<string, string>>): Option[] {
  return Object.entries(entries).map(([value, label]) => ({ value, label }));
}

/**
 * Every option list with labels in another language, in the English order and
 * with the English codes. A code the translation lacks keeps its English label.
 */
export function optionLists(labels: { readonly [K in OptionListName]?: Readonly<Record<string, string>> }): OptionLists {
  const lists = {} as OptionLists;
  for (const name of Object.keys(portal.options) as OptionListName[]) {
    const translated: Readonly<Record<string, string>> = labels[name] ?? {};
    lists[name] = Object.entries(portal.options[name]).map(([value, english]) => ({
      value,
      label: translated[value] || english,
    }));
  }
  return lists;
}

const L = portal.options;

export const ASNAF = options(L.asnaf);

export const SEX = options(L.sex);

/** Only for showing the member list of assessments made before the counts form. */
export const RELATIONSHIP = options(L.relationship);

export const MARITAL_STATUS = options(L.maritalStatus);

export const PRIMARY_LANGUAGE = options(L.primaryLanguage);

export const ASSETS = options(L.assets);

export const TENURE = options(L.tenure);

export const ROOF_TYPE = options(L.roofType);

export const WALL_TYPE = options(L.wallType);

export const FLOOR_TYPE = options(L.floorType);

export const WATER_SOURCE = options(L.waterSource);

export const TOILET_TYPE = options(L.toiletType);

export const ELECTRICITY_SOURCE = options(L.electricitySource);

export const COOKING_FUEL = options(L.cookingFuel);

export const MEALS_PER_DAY = options(L.mealsPerDay);

export const SCHOOL_ATTENDANCE = options(L.schoolAttendance);

export const NON_ATTENDANCE_REASONS = options(L.nonAttendanceReasons);

export const DEBT_PURPOSES = options(L.debtPurposes);

export const VULNERABILITIES = options(L.vulnerabilities);

export const VERIFIED_DOCUMENTS = options(L.verifiedDocuments);

/** Upload types: the verified documents plus photos and visit forms. */
export function documentTypes(lists: Pick<OptionLists, "verifiedDocuments" | "otherDocumentTypes">): Option[] {
  return [...lists.verifiedDocuments, ...lists.otherDocumentTypes];
}

export const DOCUMENT_TYPES = documentTypes({
  verifiedDocuments: VERIFIED_DOCUMENTS,
  otherDocumentTypes: options(L.otherDocumentTypes),
});

/**
 * Section Q (Economic empowerment). RR 25.3 names the fields but not their
 * values; these upper-case codes are ours until the backend lists its own.
 */
export const EE_ACTIVITY_TYPE = options(L.eeActivityType);

export const EE_PREFERRED_MODE = options(L.eePreferredMode);

export const EE_SUPPORT_NEEDED = options(L.eeSupportNeeded);

/** `eeReadiness`, set by the backend at submit (beneficiary-service V30). */
export const EE_READINESS = options(L.eeReadiness);

/** A pooled household's and its payouts' track (RR 25.3); pooling defaults to Direct assistance. */
export const POOL_TRACK = options(L.poolTrack);

export const OFFICER_RECOMMENDATION = options(L.officerRecommendation);

export const BRANCH_DECISION = options(L.branchDecision);

export const WHITELIST_REASONS = options(L.whitelistReasons);

/** Label for a key in a list, falling back to a readable version of the key. */
export function labelFor(list: Option[], value: string | null | undefined): string {
  if (!value) return "—";
  return (
    list.find((option) => option.value === value)?.label ??
    value.replaceAll("_", " ").replace(/^\w/, (char) => char.toUpperCase())
  );
}
