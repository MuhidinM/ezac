import { describe, expect, it } from "vitest";

import { readAllocation } from "@/lib/account/allocation";
import { donorErrorKey } from "@/lib/account/errors";
import { passwordAcceptable, passwordChecks } from "@/lib/account/password";
import {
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
  it("keeps the aggregates and reads list rows leniently, largest first", () => {
    const allocation = readAllocation({
      period: { label: "1448 AH", from: "2026-06-16", to: "2027-06-05" },
      totalDisbursedEtb: 120000,
      households: 48,
      byFund: [
        { fund: "Faqir", amountEtb: 20000 },
        { name: "Miskin", totalEtb: "50000" },
        { name: "Broken" },
        "junk",
      ],
      byRegion: [{ region: "Harari", amountEtb: 1000, beneficiaryName: "never shown" }],
      byTrack: [],
      note: "Commission-wide figures",
    });
    expect(allocation).toMatchObject({
      periodLabel: "1448 AH",
      totalDisbursedEtb: 120000,
      households: 48,
      note: "Commission-wide figures",
    });
    expect(allocation?.byFund.map((row) => [row.label, row.amountEtb])).toEqual([
      ["Miskin", 50000],
      ["Faqir", 20000],
    ]);
    expect(allocation?.byRegion[0]).toEqual({ key: "Harari-0", label: "Harari", amountEtb: 1000 });
  });

  it("answers null for something that isn't an object", () => {
    expect(readAllocation(null)).toBeNull();
    expect(readAllocation([])).toBeNull();
  });
});
