import { describe, expect, it } from "vitest";

import {
  activeEeFilters,
  applyEeFilters,
  capitalRangeProblem,
  EE_CANDIDATES,
  EE_FILTER_ALLOWED,
  EE_FILTER_DEFAULTS,
  EE_FILTER_KEYS,
  HOUSEHOLD_EE_FILTER_ALLOWED,
  HOUSEHOLD_EE_FILTER_DEFAULTS,
  HOUSEHOLD_EE_FILTER_KEYS,
} from "@/lib/backoffice/list-filters";
import { POOL_FILTERS, POOL_LIST_DEFAULTS, poolFilterParams, poolQuery } from "@/lib/zakat/pool-list";

const set = (changes: Partial<typeof EE_FILTER_DEFAULTS>) => ({ ...EE_FILTER_DEFAULTS, ...changes });

describe("capitalRangeProblem", () => {
  it("accepts blank, open-ended and ordered ranges", () => {
    expect(capitalRangeProblem("", "")).toBeNull();
    expect(capitalRangeProblem("5000", "")).toBeNull();
    expect(capitalRangeProblem("", "20000")).toBeNull();
    expect(capitalRangeProblem("5000", "5000")).toBeNull();
  });

  it("flags reversed, negative and non-numeric ranges", () => {
    expect(capitalRangeProblem("20000", "5000")).toBe("The minimum is higher than the maximum.");
    expect(capitalRangeProblem("-1", "")).toBe("Amounts can't be below 0.");
    expect(capitalRangeProblem("abc", "")).toBe("Enter the amounts as numbers.");
  });
});

describe("applyEeFilters", () => {
  it("sends the set filters under the backend's names (RR 25.3)", () => {
    const params = applyEeFilters(
      new URLSearchParams("status=SUBMITTED"),
      set({
        eeInterested: "true",
        eeReadiness: "READY",
        eeActivityType: "agriculture",
        eePreferredMode: "group",
        eeCapitalMin: " 5000 ",
        eeCapitalMax: "20000",
      }),
    );
    expect(Object.fromEntries(params)).toEqual({
      status: "SUBMITTED",
      eeInterested: "true",
      eeReadiness: "READY",
      eeActivityType: "agriculture",
      eePreferredMode: "group",
      eeCapitalMin: "5000",
      eeCapitalMax: "20000",
    });
  });

  it("leaves blank filters out", () => {
    expect(applyEeFilters(new URLSearchParams(), EE_FILTER_DEFAULTS).toString()).toBe("");
  });

  it("leaves a capital range that can't match out, keeping the rest", () => {
    const params = applyEeFilters(new URLSearchParams(), set({ eeInterested: "false", eeCapitalMin: "9", eeCapitalMax: "1" }));
    expect(params.toString()).toBe("eeInterested=false");
  });

  it("counts the set filters for the Filters button", () => {
    expect(activeEeFilters(EE_FILTER_DEFAULTS)).toBe(0);
    expect(activeEeFilters(set({ eeInterested: "true", eeCapitalMax: "100" }))).toBe(2);
  });

  it("allows only known values from a link, and EE candidates means interested", () => {
    expect(EE_FILTER_ALLOWED.eeInterested).toEqual(["", "true", "false"]);
    expect(EE_FILTER_ALLOWED.eeReadiness).toEqual(["", "READY", "NEEDS_TRAINING", "NOT_SUITABLE", "NOT_INTERESTED"]);
    expect(EE_FILTER_ALLOWED.eePreferredMode).toEqual(["", "individual", "group"]);
    expect(EE_FILTER_ALLOWED.eeActivityType).toContain("small_trading");
    expect(EE_CANDIDATES).toEqual({ eeInterested: "true" });
    expect(EE_FILTER_KEYS).toHaveLength(6);
  });
});

describe("EE filters on the households list", () => {
  it("are only interest and readiness (answer 7.9)", () => {
    expect(HOUSEHOLD_EE_FILTER_KEYS).toEqual(["eeInterested", "eeReadiness"]);
    expect(Object.keys(HOUSEHOLD_EE_FILTER_ALLOWED)).toEqual(["eeInterested", "eeReadiness"]);
    const params = applyEeFilters(new URLSearchParams(), { ...HOUSEHOLD_EE_FILTER_DEFAULTS, eeReadiness: "READY" });
    expect(params.toString()).toBe("eeReadiness=READY");
  });
});

describe("EE filters on the pool list", () => {
  it("are pool filters, so the counts and the export get them too", () => {
    for (const key of EE_FILTER_KEYS) expect(POOL_FILTERS).toContain(key);
    const { params } = poolQuery({ ...POOL_LIST_DEFAULTS, eeInterested: "true", eeReadiness: "NEEDS_TRAINING" }, 270, 25);
    const exportParams = poolFilterParams(params);
    expect(exportParams.get("eeInterested")).toBe("true");
    expect(exportParams.get("eeReadiness")).toBe("NEEDS_TRAINING");
    expect(exportParams.has("page")).toBe(false);
  });

  it("reports and leaves out a reversed capital range", () => {
    const { params, errors } = poolQuery({ ...POOL_LIST_DEFAULTS, eeCapitalMin: "500", eeCapitalMax: "100" }, 270, 25);
    expect(errors.capital).toBe("The minimum is higher than the maximum.");
    expect(params.has("eeCapitalMin")).toBe(false);
    expect(params.has("eeCapitalMax")).toBe(false);
  });
});
