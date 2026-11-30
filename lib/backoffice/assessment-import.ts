import { ApiError, errorData } from "@/lib/api/errors";
import { fieldLabel, issueText } from "@/lib/backoffice/assessment-steps";

/**
 * Excel import of offline assessments (contract 25.5). An officer downloads
 * the template, fills it offline and uploads it; the server checks it (dry
 * run), then turns the rows into DRAFT assessments.
 *
 * The shapes below are the ones the backend confirmed (answers 1.1-1.7).
 */

/** The BFF route for the import endpoints (longer timeout than the back office proxy). */
export const IMPORT_BFF = "/bff/assessment-imports";

/** Contract limits: .xlsx only, 5 MB, 500 rows. */
export const IMPORT_MAX_SIZE = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 500;
export const IMPORT_EXTENSIONS = [".xlsx"];
export const IMPORT_ACCEPT = ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const IMPORT_TYPES = ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"];

/** How often a PROCESSING import is asked for again. */
export const IMPORT_POLL_MS = 3_000;

export function templateUrl(assigned: boolean): string {
  return `${IMPORT_BFF}/import/template?assigned=${assigned}`;
}

export function uploadUrl(dryRun: boolean): string {
  return `${IMPORT_BFF}/imports?dryRun=${dryRun}`;
}

export function importUrl(id: string | number): string {
  return `${IMPORT_BFF}/imports/${encodeURIComponent(String(id))}`;
}

export function errorReportUrl(id: string | number): string {
  return `${importUrl(id)}/errors.xlsx`;
}

export function importPageHref(id: string | number): string {
  return `/dashboard/assessments/import/${encodeURIComponent(String(id))}`;
}

/**
 * One problem on a row (answers 1.2). Warnings are about the whole row, so
 * they have no `column` or `path` (sent as null until the backend's next
 * release, then left out).
 */
export type RawRowIssue = {
  /** The header text in the Excel file. */
  column?: string | null;
  /** The PATCH path of the answer. */
  path?: string | null;
  code: string;
  message: string;
};

/** What happened to a row, or on a dry run what would happen (answers 1.1). */
export type RowStatus = "CREATED" | "UPDATED" | "SKIPPED" | "ERROR";

export type RawImportRow = {
  row: number;
  rowId?: string | number | null;
  bin?: string | null;
  beneficiaryId?: string | number | null;
  assessmentId?: string | number | null;
  status: RowStatus;
  /** Empty lists are left out. */
  errors?: RawRowIssue[];
  warnings?: RawRowIssue[];
};

/** `counts` has exactly these keys (answers 1.3). `rows` is the number of data rows in the file. */
export type ImportCounts = {
  rows: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
};

/** The import's own status (answers 1.4). There is no DONE. */
export type ImportStatus = "PROCESSING" | "COMPLETED" | "FAILED";

/** A history entry (answers 1.5). History items have no `rows`. */
export type ImportSummary = {
  /** Null on a dry run, which is never stored. */
  importId: string | null;
  status: ImportStatus;
  dryRun?: boolean | null;
  counts: ImportCounts;
  templateVersion?: string | number | null;
  fileName?: string | null;
  fileSha256?: string | null;
  createdAt: string;
  /** Null while PROCESSING. */
  finishedAt?: string | null;
  /** The Keycloak id of whoever imported the file. */
  importedBy?: string | null;
  /** Where a FAILED import stopped; rows before it are saved. */
  failureReason?: string | null;
  /** From the backend's next release (answers 1.5); shown when present. */
  importedByName?: string | null;
  branchName?: string | null;
};

/** The POST answer and `GET imports/{id}`: the summary with every row (`[]` while a large file starts). */
export type RawImportResult = ImportSummary & { rows?: RawImportRow[] | null };

/** How a row is shown and filtered: its status, in lower case. */
export type RowKind = "created" | "updated" | "skipped" | "error";

export type RowIssue = { label: string | null; message: string };

export type ImportRow = {
  /** The spreadsheet row number. */
  row: number | null;
  key: string;
  bin: string | null;
  beneficiaryId: string | null;
  assessmentId: string | null;
  kind: RowKind;
  errors: RowIssue[];
  warnings: RowIssue[];
};

export type RowCounts = Record<RowKind, number> & { total: number; warnings: number };

/** A status, or "warnings": rows of any status that carry warnings. */
export type RowFilter = RowKind | "warnings" | "all";

function text(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

/** A row problem with a plain label for its answer (else its Excel column), and the message. */
export function rowIssue(issue: RawRowIssue): RowIssue {
  const path = text(issue.path);
  const label = path ? fieldLabel(path) : text(issue.column);
  const message = text(issue.message) ?? text(issue.code);
  return { label, message: message ? issueText(message) : "Check this value" };
}

const ROW_KINDS: Record<RowStatus, RowKind> = {
  CREATED: "created",
  UPDATED: "updated",
  SKIPPED: "skipped",
  ERROR: "error",
};

export function mapImportRow(raw: RawImportRow, index: number): ImportRow {
  const row = typeof raw.row === "number" && Number.isFinite(raw.row) ? raw.row : null;
  return {
    row,
    key: text(raw.rowId) ?? (row !== null ? `row-${row}` : `index-${index}`),
    bin: text(raw.bin),
    beneficiaryId: text(raw.beneficiaryId),
    assessmentId: text(raw.assessmentId),
    // A status this page doesn't know is shown as an error, never as saved.
    kind: ROW_KINDS[raw.status] ?? "error",
    errors: (raw.errors ?? []).map(rowIssue),
    warnings: (raw.warnings ?? []).map(rowIssue),
  };
}

export function mapImportRows(rows: RawImportRow[] | null | undefined): ImportRow[] {
  return Array.isArray(rows) ? rows.map(mapImportRow) : [];
}

export function countRows(rows: ImportRow[]): RowCounts {
  const counts: RowCounts = { total: rows.length, created: 0, updated: 0, skipped: 0, error: 0, warnings: 0 };
  for (const row of rows) {
    counts[row.kind] += 1;
    if (row.warnings.length > 0) counts.warnings += 1;
  }
  return counts;
}

export function filterRows(rows: ImportRow[], filter: RowFilter): ImportRow[] {
  if (filter === "all") return rows;
  if (filter === "warnings") return rows.filter((row) => row.warnings.length > 0);
  return rows.filter((row) => row.kind === filter);
}

/** Rows the real import will save, from a dry run's counts: the ones it would create or update. */
export function importableCount(counts: Pick<ImportCounts, "created" | "updated">): number {
  return counts.created + counts.updated;
}

/** Still running on the server (202 PROCESSING): ask again until it settles. */
export function isProcessing(status: string | null | undefined): boolean {
  return status === "PROCESSING";
}

export function isFailedImport(status: string | null | undefined): boolean {
  return status === "FAILED";
}

/** What went wrong with an upload, and what the page can offer next. */
export type ImportProblem = {
  message: string;
  /** Offer the new template (TEMPLATE_OUTDATED). */
  offerTemplate?: boolean;
  /** The earlier import of the same file (409 IMPORT_DUPLICATE_FILE). */
  duplicateOf?: string | null;
};

const FILE_PROBLEMS: Record<string, ImportProblem> = {
  TEMPLATE_OUTDATED: {
    message:
      "This file was made from an older template. Download the new template, copy your rows into it and upload it again.",
    offerTemplate: true,
  },
  NO_ROWS: { message: "The file has no filled rows. Fill one row per household on the Data sheet and upload it again." },
  TOO_MANY_ROWS: {
    message: `The file has more than ${IMPORT_MAX_ROWS} rows. Split it into smaller files and upload each one.`,
  },
  MACROS_NOT_ALLOWED: {
    message: "The file contains macros. Save it as a plain Excel workbook (.xlsx) and upload it again.",
  },
  UNREADABLE_FILE: {
    message: "We couldn't read this file. Open it in Excel, save it as .xlsx and upload it again.",
  },
};

const TOO_LARGE: ImportProblem = { message: "The file is larger than 5 MB. Split it into smaller files." };

/**
 * A plain message for an upload refused as a whole. Codes the contract lists
 * get our own wording; anything else keeps the server's message (null: let
 * ErrorAlert show it, with Retry and the sign-in prompt).
 */
export function importProblem(error: unknown): ImportProblem | null {
  if (!(error instanceof ApiError)) return null;
  if (error.code && FILE_PROBLEMS[error.code]) return FILE_PROBLEMS[error.code];
  if (error.status === 413 || error.code === "PAYLOAD_TOO_LARGE") return TOO_LARGE;
  if (error.status === 409 && error.code === "IMPORT_DUPLICATE_FILE") {
    return {
      message: "This file was already imported in the last 30 days. Its rows were not imported again.",
      duplicateOf: text(errorData(error).importId),
    };
  }
  return null;
}

/** Why the browser refuses a file before sending it, or null. */
export function importFileProblem(file: Pick<File, "name" | "size">): string | null {
  if (!file.name.toLowerCase().endsWith(".xlsx")) return "Only Excel files made from the template (.xlsx) can be imported.";
  if (file.size > IMPORT_MAX_SIZE) return "The file is larger than 5 MB. Split it into smaller files.";
  return null;
}
