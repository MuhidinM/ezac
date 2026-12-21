import type { PoolEntry, PoolTrack, WhitelistEffect } from "@/lib/api/backoffice-types";
import { ApiError } from "@/lib/api/errors";
import type { BeneficiaryType, InstitutionDocumentItem, VerificationStatus } from "@/lib/api/types";
import type { Option } from "@/lib/backoffice/options";

/**
 * Institutions in the payout pool (INSTITUTION-FAST-TRACK-API.md). An
 * institution enters the pool only through an ADMIN's FAST_TRACK whitelist
 * entry, is Direct assistance only, and has no score, risk, asnaf or EE
 * answers. Pure, so it is unit-tested.
 */

type Typed = { beneficiaryType?: BeneficiaryType | string | null };

export function isInstitution(row: Typed | null | undefined): boolean {
  return row?.beneficiaryType === "institution";
}

// ---- Whitelist form -----------------------------------------------------------

/** Reasons only institutions may use. */
export const INSTITUTION_REASONS = ["institution_support", "institution_emergency"] as const;
/** Reasons only households may use. */
export const HOUSEHOLD_REASONS = [
  "orphan_in_care",
  "severe_disability_bedridden",
  "terminal_illness",
  "elderly_no_caregiver",
  "disaster_or_displacement_emergency",
] as const;

const institutionOnly: readonly string[] = INSTITUTION_REASONS;
const householdOnly: readonly string[] = HOUSEHOLD_REASONS;

/**
 * The reason list for the beneficiary type: institutions get their two codes
 * plus the shared ones (committee referrals, other); households never see the
 * institution codes. The order of `all` is kept.
 */
export function whitelistReasonsFor(all: Option[], type: BeneficiaryType | null | undefined): Option[] {
  if (type === "institution") return all.filter((option) => !householdOnly.includes(option.value));
  return all.filter((option) => !institutionOnly.includes(option.value));
}

/** Institutions are not assessed, so PRIORITY is refused: FAST_TRACK only. */
export function whitelistEffectsFor(type: BeneficiaryType | null | undefined): WhitelistEffect[] {
  return type === "institution" ? ["FAST_TRACK"] : ["FAST_TRACK", "PRIORITY"];
}

/** The institution's KYC documents the backend checks before a whitelist entry. */
export const REQUIRED_KYC_DOCUMENTS: Record<string, string> = {
  TRADE_REGISTRATION: "trade registration",
  TAX_STATUS: "tax status",
  AUTHORITY_TO_ACT: "authority to act",
};

/** The required KYC documents not uploaded yet, by label; null when the list isn't known. */
export function missingKycDocuments(documents: InstitutionDocumentItem[] | null | undefined): string[] | null {
  if (!documents) return null;
  const uploaded = new Set(documents.filter((doc) => doc.uploaded !== false).map((doc) => doc.documentCode));
  return Object.entries(REQUIRED_KYC_DOCUMENTS)
    .filter(([code]) => !uploaded.has(code))
    .map(([, label]) => label);
}

/**
 * Why the backend will likely refuse this institution's whitelist entry, from
 * what the page knows. Not blocking: the backend checks again on request and
 * on approval. Unknown values (null/undefined) give no warning.
 */
export function institutionWhitelistWarnings(institution: {
  verificationStatus?: VerificationStatus | string | null;
  kycComplete?: boolean | null;
  missingDocuments?: string[] | null;
}): string[] {
  const warnings: string[] = [];
  if (institution.verificationStatus && institution.verificationStatus !== "verified") {
    warnings.push("The institution isn't verified yet. The backend accepts institutions that are VERIFIED only.");
  }
  if (institution.missingDocuments && institution.missingDocuments.length > 0) {
    warnings.push(`KYC documents missing: ${institution.missingDocuments.join(", ")}. All three are needed.`);
  } else if (institution.kycComplete === false && !institution.missingDocuments) {
    warnings.push("Not all three KYC documents (trade registration, tax status, authority to act) are uploaded.");
  }
  return warnings;
}

/**
 * FIELD_OFFICER and BRANCH can't request a whitelist entry for an institution
 * (the backend answers 403 ROLE_NOT_ALLOWED or OUTSIDE_SCOPE); only ADMIN adds one.
 */
export function canWhitelistInstitution(role: { isAdmin?: boolean | null } | null | undefined): boolean {
  return role?.isAdmin === true;
}

// ---- Pool rows ----------------------------------------------------------------

/** A score, risk or EE value to show: an institution row never shows one, so an empty cell is a dash, never 0. */
export function assessedValue<T>(row: Typed, value: T | null | undefined): T | null {
  if (isInstitution(row)) return null;
  return value ?? null;
}

/** Only household rows that are waiting or pooled can change track; institutions are Direct assistance only. */
export function canChangeTrack(row: Pick<PoolEntry, "poolStatus"> & Typed): boolean {
  if (isInstitution(row)) return false;
  return row.poolStatus === "AWAITING_POOL" || row.poolStatus === "POOLED";
}

/** The tracks a pooling request may use: Direct assistance only once an institution is among the rows. */
export function poolTracksFor(rows: Typed[], all: Option[]): Option[] {
  if (!rows.some(isInstitution)) return all;
  return all.filter((option) => (option.value as PoolTrack) === "DIRECT_ASSISTANCE");
}

export const TRACK_NOT_ALLOWED_TEXT =
  "Institutions are paid through Direct assistance only. They can't be pooled on, or moved to, Economic empowerment.";

/** 409 TRACK_NOT_ALLOWED in words, else null. */
export function trackNotAllowedText(error: unknown): string | null {
  return error instanceof ApiError && error.status === 409 && error.code === "TRACK_NOT_ALLOWED"
    ? TRACK_NOT_ALLOWED_TEXT
    : null;
}

/**
 * The whitelist form's inputs that a 400 VALIDATION_FAILED can point at for
 * an institution: `effect`, `reasonCode`, and `kycDocuments` (shown with the
 * beneficiary, since the form has no KYC input).
 */
export const INSTITUTION_FIELD_ERRORS = ["effect", "reasonCode", "kycDocuments"] as const;

/** GET …/institution-documents answers a list, or `{ items }` / `{ documents }`. */
export type InstitutionDocumentsResponse =
  | InstitutionDocumentItem[]
  | { items?: InstitutionDocumentItem[]; documents?: InstitutionDocumentItem[] };

export function institutionDocuments(data: InstitutionDocumentsResponse | null | undefined): InstitutionDocumentItem[] | null {
  if (!data) return null;
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.items)) return data.items;
  if (Array.isArray(data.documents)) return data.documents;
  return [];
}
