import { describe, expect, it } from "vitest";

import { ApiError } from "@/lib/api/errors";
import {
  countRows,
  errorReportUrl,
  filterRows,
  importableCount,
  importCounts,
  importFileProblem,
  importId,
  importProblem,
  isProcessing,
  mapImportRow,
  mapImportRows,
  rowIssue,
  rowKind,
  templateUrl,
  uploadUrl,
  type RawImportRow,
} from "@/lib/backoffice/assessment-import";
import { fieldLabel } from "@/lib/backoffice/assessment-steps";

const ROWS: RawImportRow[] = [
  { row: 2, rowId: "r2", bin: "EZW-AA-1234X", status: "VALID", errors: [], warnings: [] },
  {
    row: 3,
    rowId: "r3",
    bin: "EZW-AA-2345Y",
    status: "WARNING",
    errors: [],
    warnings: [{ path: "household.totalMembers", message: "larger than usual" }],
  },
  {
    row: 4,
    bin: null,
    status: "ERROR",
    errors: [{ column: "F", code: "REQUIRED", message: "required" }],
    warnings: [],
  },
  { row: 5, bin: "EZW-AA-3456Z", status: "SKIPPED" },
  { row: 6, bin: "EZW-AA-4567A", status: "VALID", errors: [{ field: "housing.roofType", message: "unknown value" }] },
];

describe("rowIssue", () => {
  it("labels an answer path with the wizard's names", () => {
    expect(rowIssue({ path: "housing.roofType", message: "unknown value" })).toEqual({
      label: fieldLabel("housing.roofType"),
      message: "Unknown value",
    });
  });

  it("reads `field` like `path`, and names a column when there is no path", () => {
    expect(rowIssue({ field: "household.totalMembers", message: "x" })?.label).toBe(fieldLabel("household.totalMembers"));
    expect(rowIssue({ column: "F", message: "required" })).toEqual({ label: "Column F", message: "Required" });
  });

  it("falls back to the code, accepts plain strings and drops empty entries", () => {
    expect(rowIssue({ path: "x", code: "REQUIRED" })?.message).toBe("REQUIRED");
    expect(rowIssue("bad date")).toEqual({ label: null, message: "Bad date" });
    expect(rowIssue("  ")).toBeNull();
    expect(rowIssue({})).toBeNull();
  });
});

describe("rowKind", () => {
  it("reads the status in any case", () => {
    expect(rowKind("valid", 0, 0)).toBe("valid");
    expect(rowKind("Warning", 0, 0)).toBe("warning");
    expect(rowKind("ERROR", 0, 0)).toBe("error");
    expect(rowKind("SKIPPED", 0, 0)).toBe("skipped");
  });

  it("never shows a row with errors as valid, and a row with warnings as a warning", () => {
    expect(rowKind("VALID", 1, 0)).toBe("error");
    expect(rowKind("SKIPPED", 1, 0)).toBe("error");
    expect(rowKind(null, 0, 2)).toBe("warning");
    expect(rowKind("IMPORTED", 0, 0)).toBe("valid");
  });
});

describe("mapImportRow", () => {
  it("maps the server row", () => {
    expect(
      mapImportRow({ row: 7, rowId: 70, bin: " B1 ", beneficiaryId: 12, assessmentId: 99, status: "VALID" }, 0),
    ).toEqual({
      row: 7,
      key: "70",
      bin: "B1",
      name: null,
      beneficiaryId: "12",
      assessmentId: "99",
      kind: "valid",
      status: "VALID",
      errors: [],
      warnings: [],
    });
  });

  it("keys rows without a rowId by row number, then by position", () => {
    expect(mapImportRow({ row: 4 }, 0).key).toBe("row-4");
    expect(mapImportRow({}, 3).key).toBe("index-3");
  });

  it("treats missing lists as empty", () => {
    expect(mapImportRows(null)).toEqual([]);
    expect(mapImportRow({ row: 1, errors: null, warnings: undefined }, 0)).toMatchObject({ errors: [], warnings: [] });
  });
});

describe("counts and filters", () => {
  const rows = mapImportRows(ROWS);

  it("counts each kind", () => {
    expect(countRows(rows)).toEqual({ total: 5, valid: 1, warning: 1, error: 2, skipped: 1 });
  });

  it("filters by kind, and 'all' keeps every row in order", () => {
    expect(filterRows(rows, "all").map((row) => row.row)).toEqual([2, 3, 4, 5, 6]);
    expect(filterRows(rows, "error").map((row) => row.row)).toEqual([4, 6]);
    expect(filterRows(rows, "warning").map((row) => row.row)).toEqual([3]);
    expect(filterRows(rows, "skipped").map((row) => row.row)).toEqual([5]);
  });

  it("imports valid rows and rows with only warnings", () => {
    expect(importableCount(countRows(rows))).toBe(2);
  });
});

describe("importCounts", () => {
  it("prefers the server's counts", () => {
    expect(importCounts({ counts: { total: 10, valid: 7, warnings: 1, errors: 2, created: 8 }, rows: ROWS })).toEqual({
      total: 10,
      valid: 7,
      warning: 1,
      error: 2,
      skipped: 1,
      created: 8,
    });
  });

  it("counts the rows when the server sent no counts", () => {
    expect(
      importCounts({ rows: [{ row: 2, status: "VALID", assessmentId: 5 }, { row: 3, status: "ERROR" }] }),
    ).toEqual({ total: 2, valid: 1, warning: 0, error: 1, skipped: 0, created: 1 });
  });

  it("leaves unknown counts empty for a history entry without rows", () => {
    expect(importCounts({ counts: { total: 3 } })).toEqual({
      total: 3,
      valid: null,
      warning: null,
      error: null,
      skipped: null,
      created: null,
    });
  });
});

describe("import status and ids", () => {
  it("keeps polling only while the server is still working", () => {
    expect(isProcessing("PROCESSING")).toBe(true);
    expect(isProcessing("processing")).toBe(true);
    expect(isProcessing("COMPLETED")).toBe(false);
    expect(isProcessing(null)).toBe(false);
  });

  it("reads importId, else id", () => {
    expect(importId({ importId: 4 })).toBe("4");
    expect(importId({ id: "9" })).toBe("9");
    expect(importId({})).toBeNull();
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
    expect(importProblem(refused("IMPORT_DUPLICATE_FILE", 409, { importId: 31 }))).toMatchObject({ duplicateOf: "31" });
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
