import { describe, expect, it } from "vitest";

import { allocationLabel, readAllocation, type Allocation } from "@/lib/account/allocation";
import { splitClaimCode } from "@/lib/account/claim";
import { donorErrorKey } from "@/lib/account/errors";
import { passwordAcceptable, passwordChecks } from "@/lib/account/password";
import {
  GENERAL_CAUSE_ID,
  currentHijriYear,
  filtersFromSearch,
  hijriYear,
  hijriYearFromLabel,
  hijriYearOptions,
  historyQuery,
  isIsoDate,
  isPublicId,
} from "@/lib/account/query";

describe("historyQuery", () => {
  it("sends page and limit, and leaves empty filters out", () => {
    expect(historyQuery({})).toEqual({ ok: true, query: "page=1&limit=20" });
    expect(historyQuery({ page: 2, limit: 50, type: "", from: "", to: " ", causeId: "" })).toEqual({
      ok: true,
      query: "page=2&limit=50",
    });
  });

  it("passes the date range, type and cause", () => {
    const result = historyQuery({ type: "zakat", from: "2026-01-01", to: "2026-11-27", causeId: "c-42" });
    expect(result).toEqual({ ok: true, query: "page=1&limit=20&type=zakat&from=2026-01-01&to=2026-11-27&causeId=c-42" });
  });

  it("refuses a range that runs backwards, bad dates and odd values", () => {
    expect(historyQuery({ from: "2026-05-02", to: "2026-05-01" })).toEqual({ ok: false, problem: "range" });
    expect(historyQuery({ from: "2026-02-30" })).toEqual({ ok: false, problem: "dates" });
    expect(historyQuery({ to: "27/11/2026" })).toEqual({ ok: false, problem: "dates" });
    expect(historyQuery({ limit: 101 }).ok).toBe(false);
    expect(historyQuery({ page: 0 }).ok).toBe(false);
    expect(historyQuery({ type: "bitcoin" as never }).ok).toBe(false);
    expect(historyQuery({ causeId: "../admin" }).ok).toBe(false);
  });

  it("reads the same filters back from a query string (the BFF re-checks them)", () => {
    const search = new URLSearchParams("page=3&limit=10&type=sadaqah&from=2026-01-01&causeId=general&extra=x");
    expect(historyQuery(filtersFromSearch(search))).toEqual({
      ok: true,
      query: "page=3&limit=10&type=sadaqah&from=2026-01-01&causeId=general",
    });
    expect(historyQuery(filtersFromSearch(new URLSearchParams("page=abc"))).ok).toBe(false);
  });

  it("filters the General Zakat fund with causeId=general, in lower case (answers 5.3)", () => {
    expect(GENERAL_CAUSE_ID).toBe("general");
    expect(historyQuery({ causeId: GENERAL_CAUSE_ID })).toEqual({ ok: true, query: "page=1&limit=20&causeId=general" });
  });
});

describe("splitClaimCode", () => {
  const TOKEN = "pt_9xKq2LmN7vB4cR8tYw3Z";

  it("splits a pasted claim code on the usual separators", () => {
    for (const sep of [" ", "\n", " | ", "|", ",", ";", "/", "#", ":", "."]) {
      expect(splitClaimCode(`zp_k7m2q9xa4bnc8d3e${sep}${TOKEN}`)).toEqual({
        paymentId: "zp_k7m2q9xa4bnc8d3e",
        paymentToken: TOKEN,
      });
    }
    expect(splitClaimCode(`  zp_k7m2q9xa4bnc8d3e   ${TOKEN}  `)).toMatchObject({ paymentToken: TOKEN });
  });

  it("leaves a payment number or a token on its own alone", () => {
    expect(splitClaimCode("zp_k7m2q9xa4bnc8d3e")).toBeNull();
    expect(splitClaimCode(TOKEN)).toBeNull();
    expect(splitClaimCode("")).toBeNull();
    expect(splitClaimCode("zp_k7m2q9xa4bnc8d3e |")).toBeNull();
  });

  it("doesn't split a short tail after ':' or '.', which may be part of an id", () => {
    expect(splitClaimCode("zp_abc:12")).toBeNull();
    expect(splitClaimCode("ZC-2026.000123")).toBeNull();
  });

  it("refuses a first part that isn't a payment number, or more than two parts", () => {
    expect(splitClaimCode(`../x ${TOKEN}`)).toBeNull();
    expect(splitClaimCode(`zp_1 ${TOKEN} extra`)).toBeNull();
  });
});

describe("ids and dates", () => {
  it("accepts the ids the services hand out, nothing that could change a path", () => {
    for (const id of ["ds_k7m2p9q4w8x3n6t5", "pr_m3k8q2w7n5x9t4p6", "zp_k7m2q9xa4bnc8d3e", "ZC-2026-000123", "TXN17616288005821"]) {
      expect(isPublicId(id)).toBe(true);
    }
    for (const id of ["", "../x", "a/b", "a%2Fb", " zp_1", "x".repeat(200), 42]) {
      expect(isPublicId(id)).toBe(false);
    }
  });

  it("checks calendar dates", () => {
    expect(isIsoDate("2026-11-27")).toBe(true);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-1-1")).toBe(false);
  });
});

describe("Hijri years", () => {
  it("accepts 1400 AH up to the current year (answers 5.4)", () => {
    const now = new Date("2026-11-27T09:00:00Z"); // 1448 AH
    expect(hijriYear("1400", now)).toBe(1400);
    expect(hijriYear("1399", now)).toBeNull();
    expect(hijriYear("1448", now)).toBe(1448);
    // One year of slack for a calendar that turned a day earlier.
    expect(hijriYear("1449", now)).toBe(1449);
    expect(hijriYear("1450", now)).toBeNull();
  });

  it("reads a year from a query value or the summary's label", () => {
    expect(hijriYear("1448")).toBe(1448);
    expect(hijriYear("2026")).toBeNull();
    expect(hijriYear("14a8")).toBeNull();
    expect(hijriYear(null)).toBeNull();
    expect(hijriYearFromLabel("1448 AH")).toBe(1448);
    expect(hijriYearFromLabel("")).toBeNull();
  });

  it("offers the current year and the ones before it, newest first", () => {
    expect(hijriYearOptions(1448, 3)).toEqual([1448, 1447, 1446]);
    expect(hijriYearOptions(null)).toEqual([]);
  });

  it("knows today's Hijri year from the calendar", () => {
    // 27 November 2026 falls in 1448 AH.
    expect(currentHijriYear(new Date("2026-11-27T09:00:00Z"))).toBe(1448);
  });
});

describe("donorErrorKey", () => {
  it("maps the services' codes to the donor's sentences", () => {
    expect(donorErrorKey("OTP_WRONG", 400)).toBe("otpWrong");
    expect(donorErrorKey("SIGNUP_EXPIRED", 409)).toBe("flowExpired");
    expect(donorErrorKey("EXPIRED", 409)).toBe("flowExpired");
    expect(donorErrorKey("CLAIM_TOKEN_INVALID", 403)).toBe("claimTokenInvalid");
    expect(donorErrorKey("ALREADY_CLAIMED", 409)).toBe("alreadyClaimed");
    expect(donorErrorKey("CURRENT_PASSWORD_INVALID", 400)).toBe("wrongPassword");
    expect(donorErrorKey("NOT_DONOR_ACCOUNT", 403)).toBe("notDonorAccount");
  });

  it("falls back by status for codes it doesn't know", () => {
    expect(donorErrorKey(null, 0)).toBe("network");
    expect(donorErrorKey("SOMETHING_NEW", 401)).toBe("sessionEnded");
    expect(donorErrorKey(undefined, 429)).toBe("tooManyAttempts");
    expect(donorErrorKey(undefined, 503)).toBe("serviceDown");
    expect(donorErrorKey(undefined, 418)).toBe("generic");
  });
});

describe("password rules", () => {
  it("follows the auth service: 10+ characters with upper, lower, digit and symbol", () => {
    expect(passwordAcceptable("Example#Pass1")).toBe(true);
    expect(passwordChecks("example#pass1")).toMatchObject({ upper: false, lower: true, digit: true, symbol: true });
    expect(passwordAcceptable("Short#1a")).toBe(false);
    expect(passwordAcceptable("NoSymbolPass1")).toBe(false);
    expect(passwordAcceptable(`Aa1#${"x".repeat(200)}`)).toBe(false);
  });
});

describe("readAllocation", () => {
  const ANSWER: Allocation = {
    period: { label: "1448 AH", from: "2026-06-16", to: "2027-06-05" },
    totalDisbursedEtb: 120000,
    households: 48,
    byFund: [
      { key: "ZAKAT", disbursedEtb: 100000, households: 40 },
      { key: "WAQF", disbursedEtb: 20000, households: 8 },
    ],
    byRegion: [{ key: "Harari", disbursedEtb: 1000, households: 1 }],
    byTrack: [{ key: "DIRECT_ASSISTANCE", disbursedEtb: 84000, households: 34 }],
    note: "Commission-wide figures",
  };

  it("keeps the confirmed shape as sent, in the server's order (answers 5.2)", () => {
    expect(readAllocation(ANSWER)).toEqual(ANSWER);
  });

  it("passes on only the documented fields", () => {
    const extra = {
      ...ANSWER,
      payouts: [{ beneficiaryName: "never shown" }],
      byRegion: [{ key: "Harari", disbursedEtb: 1000, households: 1, beneficiaryName: "never shown" }],
    } as unknown as Allocation;
    expect(JSON.stringify(readAllocation(extra))).not.toContain("never shown");
  });

  it("reads a missing note and missing lists as empty", () => {
    const sparse = { ...ANSWER, note: undefined, byTrack: undefined } as unknown as Allocation;
    expect(readAllocation(sparse)).toMatchObject({ note: null, byTrack: [] });
  });
});

describe("allocationLabel", () => {
  const labels = {
    funds: { ZAKAT: "Zakat", WAQF: "Waqf" },
    tracks: { ECONOMIC_EMPOWERMENT: "Economic empowerment", DIRECT_ASSISTANCE: "Direct assistance" },
    unknownRegion: "Region not recorded",
  };

  it("maps fund and track keys to labels, and keeps region names", () => {
    expect(allocationLabel("fund", "WAQF", labels)).toBe("Waqf");
    expect(allocationLabel("track", "ECONOMIC_EMPOWERMENT", labels)).toBe("Economic empowerment");
    expect(allocationLabel("region", "Harari", labels)).toBe("Harari");
    expect(allocationLabel("region", "Unknown", labels)).toBe("Region not recorded");
  });

  it("makes a readable label for a key it doesn't know yet", () => {
    expect(allocationLabel("fund", "SADAQAH_JARIYAH", labels)).toBe("Sadaqah jariyah");
  });
});
