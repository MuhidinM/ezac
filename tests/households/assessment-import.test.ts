import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api/errors";
import {
  countRows,
  errorReportUrl,
  filterRows,
  importableCount,
  importFileProblem,
  importProblem,
  isFailedImport,
  isProcessing,
  mapImportRow,
  mapImportRows,
  rowIssue,
  templateUrl,
  uploadUrl,
  type RawImportRow,
} from "@/lib/backoffice/assessment-import";
import { fieldLabel } from "@/lib/backoffice/assessment-steps";

const ROWS: RawImportRow[] = [
  { row: 2, rowId: "r2", bin: "EZW-WLK-4K7MU", status: "CREATED", assessmentId: "a2" },
  {
    row: 3,
    rowId: "r3",
    bin: "EZW-WLK-AAAAG",
    status: "UPDATED",
    assessmentId: "a3",
    // Today the backend sends null column and path on warnings.
    warnings: [{ column: null, path: null, code: "LARGE_HOUSEHOLD", message: "larger than usual" }],
  },
  {
    row: 4,
    bin: null,
    status: "ERROR",
    errors: [{ column: "Income: salary", path: "income.salary", code: "NOT_A_NUMBER", message: "must be a number" }],
  },
  { row: 5, bin: "EZW-WLK-K7MCN", status: "SKIPPED" },
  { row: 6, bin: "EZW-AB12-CD34", status: "CREATED", warnings: [{ code: "OLD_DATE", message: "old date" }] },
];

describe("rowIssue", () => {
  it("labels an answer path with the wizard's names", () => {
    expect(rowIssue({ column: "Income: salary", path: "income.salary", code: "NOT_A_NUMBER", message: "must be a number" })).toEqual({
      label: fieldLabel("income.salary"),
      message: "Must be a number",
    });
  });

  it("names the Excel column when there is no path, and nothing for a whole-row warning", () => {
    expect(rowIssue({ column: "Roof type", code: "UNKNOWN_OPTION", message: "unknown value" })).toEqual({
      label: "Roof type",
      message: "Unknown value",
    });
    expect(rowIssue({ column: null, path: null, code: "X", message: "whole row" })).toEqual({
      label: null,
      message: "Whole row",
    });
  });

  it("falls back to the code when the message is blank", () => {
    expect(rowIssue({ path: "x", code: "REQUIRED", message: " " }).message).toBe("REQUIRED");
  });
});

describe("mapImportRow", () => {
  it("maps the server row", () => {
    expect(
      mapImportRow({ row: 7, rowId: 70, bin: " B1 ", beneficiaryId: 12, assessmentId: 99, status: "CREATED" }, 0),
    ).toEqual({
      row: 7,
      key: "70",
      bin: "B1",
      beneficiaryId: "12",
      assessmentId: "99",
      kind: "created",
      errors: [],
      warnings: [],
    });
  });

  it("maps each of the four statuses", () => {
    expect(mapImportRows(ROWS).map((row) => row.kind)).toEqual(["created", "updated", "error", "skipped", "created"]);
  });

  it("shows a status it doesn't know as an error", () => {
    expect(mapImportRow({ row: 1, status: "DONE" as never }, 0).kind).toBe("error");
  });

  it("keys rows without a rowId by row number", () => {
    expect(mapImportRow({ row: 4, status: "SKIPPED" }, 0).key).toBe("row-4");
  });

  it("treats left-out lists as empty", () => {
    expect(mapImportRows(null)).toEqual([]);
    expect(mapImportRow({ row: 1, status: "CREATED" }, 0)).toMatchObject({ errors: [], warnings: [] });
  });
});

describe("counts and filters", () => {
  const rows = mapImportRows(ROWS);

  it("counts each status and the rows with warnings", () => {
    expect(countRows(rows)).toEqual({ total: 5, created: 2, updated: 1, error: 1, skipped: 1, warnings: 2 });
  });

  it("filters by status or warnings, and 'all' keeps every row in order", () => {
    expect(filterRows(rows, "all").map((row) => row.row)).toEqual([2, 3, 4, 5, 6]);
    expect(filterRows(rows, "created").map((row) => row.row)).toEqual([2, 6]);
    expect(filterRows(rows, "error").map((row) => row.row)).toEqual([4]);
    expect(filterRows(rows, "warnings").map((row) => row.row)).toEqual([3, 6]);
    expect(filterRows(rows, "skipped").map((row) => row.row)).toEqual([5]);
  });

  it("imports the rows a dry run would create or update", () => {
    expect(importableCount({ created: 7, updated: 2 })).toBe(9);
    expect(importableCount({ created: 0, updated: 0 })).toBe(0);
  });
});

describe("import status", () => {
  it("keeps polling only while PROCESSING", () => {
    expect(isProcessing("PROCESSING")).toBe(true);
    expect(isProcessing("COMPLETED")).toBe(false);
    expect(isProcessing("FAILED")).toBe(false);
    expect(isProcessing(null)).toBe(false);
  });

  it("knows FAILED, and nothing called DONE", () => {
    expect(isFailedImport("FAILED")).toBe(true);
    expect(isFailedImport("COMPLETED")).toBe(false);
  });

  it("builds the BFF paths", () => {
    expect(templateUrl(true)).toBe("/bff/assessment-imports/import/template?assigned=true");
    expect(uploadUrl(true)).toBe("/bff/assessment-imports/imports?dryRun=true");
    expect(uploadUrl(false)).toBe("/bff/assessment-imports/imports?dryRun=false");
    expect(errorReportUrl(12)).toBe("/bff/assessment-imports/imports/12/errors.xlsx");
  });
});

describe("importProblem", () => {
  const refused = (code: string, status = 400, data: unknown = null) =>
    new ApiError("server text", status, [], data, code);

  it("words each refusal the contract lists", () => {
    expect(importProblem(refused("TEMPLATE_OUTDATED"))).toMatchObject({ offerTemplate: true });
    for (const code of ["NO_ROWS", "TOO_MANY_ROWS", "MACROS_NOT_ALLOWED", "UNREADABLE_FILE"]) {
      expect(importProblem(refused(code))?.message).toBeTruthy();
      expect(importProblem(refused(code))?.message).not.toBe("server text");
    }
  });

  it("links a duplicate file to the earlier import", () => {
    expect(importProblem(refused("IMPORT_DUPLICATE_FILE", 409, { importId: "31" }))).toMatchObject({ duplicateOf: "31" });
    expect(importProblem(refused("IMPORT_DUPLICATE_FILE", 409))).toMatchObject({ duplicateOf: null });
  });

  it("explains a file over 5 MB with or without a code", () => {
    expect(importProblem(new ApiError("x", 413))?.message).toContain("5 MB");
    expect(importProblem(refused("PAYLOAD_TOO_LARGE", 413))?.message).toContain("5 MB");
  });

  it("leaves other errors to ErrorAlert", () => {
    expect(importProblem(new ApiError("offline", 0))).toBeNull();
    expect(importProblem(refused("ROLE_NOT_ALLOWED", 403))).toBeNull();
    expect(importProblem(new Error("x"))).toBeNull();
  });
});

describe("importFileProblem", () => {
  it("takes .xlsx up to 5 MB only", () => {
    expect(importFileProblem({ name: "rows.XLSX", size: 1000 })).toBeNull();
    expect(importFileProblem({ name: "rows.xls", size: 1000 })).toMatch(/\.xlsx/);
    expect(importFileProblem({ name: "rows.xlsm", size: 1000 })).toMatch(/\.xlsx/);
    expect(importFileProblem({ name: "rows.xlsx", size: 5 * 1024 * 1024 + 1 })).toMatch(/5 MB/);
  });
});
