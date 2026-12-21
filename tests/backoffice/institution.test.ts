import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api/errors";
import {
  assessedValue,
  canChangeTrack,
  canWhitelistInstitution,
  institutionDocuments,
  institutionWhitelistWarnings,
  isInstitution,
  missingKycDocuments,
  poolTracksFor,
  TRACK_NOT_ALLOWED_TEXT,
  trackNotAllowedText,
  whitelistEffectsFor,
  whitelistReasonsFor,
} from "@/lib/backoffice/institution";
import { POOL_TRACK, WHITELIST_REASONS } from "@/lib/backoffice/options";
import { trackChangeProblem } from "@/lib/zakat/track";

const values = (options: { value: string }[]) => options.map((option) => option.value);

describe("whitelist reasons by beneficiary type", () => {
  it("gives institutions their two codes and the shared ones, no household codes", () => {
    expect(values(whitelistReasonsFor(WHITELIST_REASONS, "institution"))).toEqual([
      "institution_support",
      "institution_emergency",
      "committee_referral",
      "shariah_committee_referral",
      "other",
    ]);
  });

  it("never shows households the institution codes", () => {
    const household = values(whitelistReasonsFor(WHITELIST_REASONS, "individual"));
    expect(household).not.toContain("institution_support");
    expect(household).not.toContain("institution_emergency");
    expect(household).toContain("orphan_in_care");
    expect(household).toContain("other");
    // An unknown type (the record isn't loaded) is treated as a household.
    expect(values(whitelistReasonsFor(WHITELIST_REASONS, undefined))).toEqual(household);
  });

  it("offers institutions FAST_TRACK only", () => {
    expect(whitelistEffectsFor("institution")).toEqual(["FAST_TRACK"]);
    expect(whitelistEffectsFor("individual")).toEqual(["FAST_TRACK", "PRIORITY"]);
  });

  it("lets only ADMIN whitelist an institution", () => {
    expect(canWhitelistInstitution({ isAdmin: true })).toBe(true);
    expect(canWhitelistInstitution({ isAdmin: false })).toBe(false);
    expect(canWhitelistInstitution(null)).toBe(false);
  });
});

describe("institution checks before a whitelist request", () => {
  it("lists the required KYC documents not uploaded", () => {
    expect(missingKycDocuments(null)).toBeNull();
    expect(
      missingKycDocuments([
        { documentCode: "TRADE_REGISTRATION", uploaded: true },
        { documentCode: "TAX_STATUS", uploaded: false },
      ]),
    ).toEqual(["tax status", "authority to act"]);
    expect(
      missingKycDocuments([
        { documentCode: "TRADE_REGISTRATION" },
        { documentCode: "TAX_STATUS" },
        { documentCode: "AUTHORITY_TO_ACT" },
      ]),
    ).toEqual([]);
  });

  it("reads the documents list in each shape the backend sends", () => {
    const doc = { documentCode: "TAX_STATUS" };
    expect(institutionDocuments(undefined)).toBeNull();
    expect(institutionDocuments([doc])).toEqual([doc]);
    expect(institutionDocuments({ items: [doc] })).toEqual([doc]);
    expect(institutionDocuments({ documents: [doc] })).toEqual([doc]);
  });

  it("warns when not verified or KYC is incomplete, and stays quiet when unknown", () => {
    expect(institutionWhitelistWarnings({})).toEqual([]);
    expect(institutionWhitelistWarnings({ verificationStatus: "verified", kycComplete: true, missingDocuments: [] })).toEqual([]);
    const both = institutionWhitelistWarnings({ verificationStatus: "pending", missingDocuments: ["tax status"] });
    expect(both).toHaveLength(2);
    expect(both[0]).toMatch(/isn't verified/);
    expect(both[1]).toMatch(/tax status/);
    expect(institutionWhitelistWarnings({ verificationStatus: "verified", kycComplete: false })[0]).toMatch(/KYC/);
  });
});

describe("institution pool rows", () => {
  const institution = { beneficiaryType: "institution" as const, poolStatus: "POOLED" as const };
  const household = { beneficiaryType: "individual" as const, poolStatus: "POOLED" as const };

  it("tells rows apart, treating a missing type as a household", () => {
    expect(isInstitution(institution)).toBe(true);
    expect(isInstitution(household)).toBe(false);
    expect(isInstitution({})).toBe(false);
  });

  it("blanks score, risk and EE on institution rows, never 0", () => {
    expect(assessedValue(institution, 0)).toBeNull();
    expect(assessedValue(institution, "HIGH")).toBeNull();
    expect(assessedValue(household, 0)).toBe(0);
    expect(assessedValue(household, undefined)).toBeNull();
  });

  it("offers no track change on institution rows", () => {
    expect(canChangeTrack(institution)).toBe(false);
    expect(canChangeTrack(household)).toBe(true);
    expect(canChangeTrack({ ...household, poolStatus: "DISBURSED" })).toBe(false);
  });

  it("limits pooling to Direct assistance once an institution is selected", () => {
    expect(values(poolTracksFor([household], POOL_TRACK))).toEqual(values(POOL_TRACK));
    expect(values(poolTracksFor([household, institution], POOL_TRACK))).toEqual(["DIRECT_ASSISTANCE"]);
  });

  it("maps 409 TRACK_NOT_ALLOWED to a clear message", () => {
    const error = new ApiError("an institution is Direct Assistance only", 409, [], null, "TRACK_NOT_ALLOWED");
    expect(trackNotAllowedText(error)).toBe(TRACK_NOT_ALLOWED_TEXT);
    expect(trackNotAllowedText(new ApiError("x", 409, [], null, "CONFLICT"))).toBeNull();
    expect(trackChangeProblem(error)).toMatch(/Direct assistance only/);
  });
});
