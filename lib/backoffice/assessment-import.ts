import { ApiError, errorData } from "@/lib/api/errors";
import { fieldLabel, issueText } from "@/lib/backoffice/assessment-steps";

/**
 * Excel import of offline assessments (contract 25.5). An officer downloads
 * the template, fills it offline and uploads it; the server checks it (dry
 * run), then turns the valid rows into DRAFT assessments.
 *
 * The contract names the fields but not every shape (row status values, the
 * `errors[]` entries, `counts`), so the readers below accept the likely
 * spellings and fall back to what the rows say.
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

/** One problem on a row as the server sends it: a string or `{ field|path|column, code, message }`. */
export type RawRowIssue =
  | string
  | {
      field?: string | null;
      path?: string | null;
      column?: string | null;
      code?: string | null;
      message?: string | null;
    };

export type RawImportRow = {
  row?: number | null;
  rowId?: string | number | null;
  bin?: string | null;
  beneficiaryId?: string | number | null;
  assessmentId?: string | number | null;
  status?: string | null;
  errors?: RawRowIssue[] | null;
  warnings?: RawRowIssue[] | null;
  /** Not in the contract; shown when sent. */
  fullName?: string | null;
  beneficiaryName?: string | null;
};

export type ImportCountsRaw = Record<string, number | null | undefined>;

export type RawImportResult = {
  importId?: string | number | null;
  id?: string | number | null;
  status?: string | null;
  counts?: ImportCountsRaw | null;
  rows?: RawImportRow[] | null;
  fileName?: string | null;
  createdAt?: string | null;
  completedAt?: string | null;
  importedAt?: string | null;
  officerName?: string | null;
  createdByName?: string | null;
  importedByName?: string | null;
  branchName?: string | null;
  dryRun?: boolean | null;
};

/** How a row is shown and filtered. "skipped": imported before, unchanged. */
export type RowKind = "valid" | "warning" | "error" | "skipped";

export type RowIssue = { label: string | null; message: string };

export type ImportRow = {
  /** The spreadsheet row number. */
  row: number | null;
  key: string;
  bin: string | null;
  name: string | null;
  beneficiaryId: string | null;
  assessmentId: string | null;
  kind: RowKind;
  /** The server's own status, for the record. */
  status: string | null;
  errors: RowIssue[];
  warnings: RowIssue[];
};

export type RowCounts = Record<RowKind, number> & { total: number };

export type RowFilter = RowKind | "all";

function text(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

/** A row problem with a plain label for its answer (or column), and the message. */
export function rowIssue(issue: RawRowIssue): RowIssue | null {
  if (typeof issue === "string") return issue.trim() ? { label: null, message: issueText(issue) } : null;
  if (!issue || typeof issue !== "object") return null;
  const path = text(issue.path) ?? text(issue.field);
  const column = text(issue.column);
  const label = path ? fieldLabel(path) : column ? `Column ${column}` : null;
  const message = text(issue.message) ?? text(issue.code);
  if (!message && !label) return null;
  return { label, message: message ? issueText(message) : "Check this value" };
}

function issues(list: RawRowIssue[] | null | undefined): RowIssue[] {
  if (!Array.isArray(list)) return [];
  return list.map(rowIssue).filter((item): item is RowIssue => item !== null);
}

/**
 * The row's kind from its status, with errors and warnings deciding when the
 * status is missing or unfamiliar: a row with errors is never shown as valid.
 */
export function rowKind(status: string | null | undefined, errorCount: number, warningCount: number): RowKind {
  const value = (status ?? "").toUpperCase();
  if (errorCount > 0 || ["ERROR", "INVALID", "FAILED", "REJECTED"].includes(value)) return "error";
  if (["SKIPPED", "DUPLICATE", "UNCHANGED", "ALREADY_IMPORTED"].includes(value)) return "skipped";
  if (warningCount > 0 || value === "WARNING") return "warning";
  return "valid";
}

export function mapImportRow(raw: RawImportRow, index: number): ImportRow {
  const errors = issues(raw.errors);
  const warnings = issues(raw.warnings);
  const row = typeof raw.row === "number" && Number.isFinite(raw.row) ? raw.row : null;
  return {
    row,
    key: text(raw.rowId) ?? (row !== null ? `row-${row}` : `index-${index}`),
    bin: text(raw.bin),
    name: text(raw.beneficiaryName) ?? text(raw.fullName),
    beneficiaryId: text(raw.beneficiaryId),
    assessmentId: text(raw.assessmentId),
    kind: rowKind(raw.status, errors.length, warnings.length),
    status: text(raw.status),
    errors,
    warnings,
  };
}

export function mapImportRows(rows: RawImportRow[] | null | undefined): ImportRow[] {
  return Array.isArray(rows) ? rows.map(mapImportRow) : [];
}

export function countRows(rows: ImportRow[]): RowCounts {
  const counts: RowCounts = { total: rows.length, valid: 0, warning: 0, error: 0, skipped: 0 };
  for (const row of rows) counts[row.kind] += 1;
  return counts;
}

export function filterRows(rows: ImportRow[], filter: RowFilter): ImportRow[] {
  return filter === "all" ? rows : rows.filter((row) => row.kind === filter);
}

/** Rows the real import will turn into drafts: valid ones and ones with only warnings. */
export function importableCount(counts: Pick<RowCounts, "valid" | "warning">): number {
  return counts.valid + counts.warning;
}

/** The first number among the keys the server may use for one count. */
function pick(counts: ImportCountsRaw | null | undefined, keys: string[]): number | null {
  if (!counts || typeof counts !== "object") return null;
  for (const key of keys) {
    const value = counts[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return null;
}

export type ImportCounts = {
  total: number | null;
  valid: number | null;
  warning: number | null;
  error: number | null;
  skipped: number | null;
  /** Drafts created (real imports only). */
  created: number | null;
};

/**
 * The counts to show for an import: the server's `counts` when sent (history
 * entries have no rows), else counted from the rows.
 */
export function importCounts(result: Pick<RawImportResult, "counts" | "rows"> | null | undefined): ImportCounts {
  const counts = result?.counts;
  const rows = Array.isArray(result?.rows) ? mapImportRows(result.rows) : null;
  const fromRows = rows ? countRows(rows) : null;
  const createdFromRows = rows ? rows.filter((row) => row.assessmentId !== null).length : null;
  return {
    total: pick(counts, ["total", "totalRows", "rows"]) ?? fromRows?.total ?? null,
    valid: pick(counts, ["valid", "validRows", "ok"]) ?? fromRows?.valid ?? null,
    warning: pick(counts, ["warning", "warnings", "warningRows"]) ?? fromRows?.warning ?? null,
    error: pick(counts, ["error", "errors", "invalid", "errorRows", "failed"]) ?? fromRows?.error ?? null,
    skipped: pick(counts, ["skipped", "duplicates", "unchanged"]) ?? fromRows?.skipped ?? null,
    created: pick(counts, ["created", "imported", "drafts", "createdDrafts"]) ?? createdFromRows,
  };
}

export function importId(result: Pick<RawImportResult, "importId" | "id"> | null | undefined): string | null {
  return text(result?.importId) ?? text(result?.id);
}

/** Still running on the server (202 PROCESSING): ask again until it settles. */
export function isProcessing(status: string | null | undefined): boolean {
  return ["PROCESSING", "PENDING", "QUEUED", "RUNNING"].includes((status ?? "").toUpperCase());
}

export function isFailedImport(status: string | null | undefined): boolean {
  return ["FAILED", "ERROR"].includes((status ?? "").toUpperCase());
}

/** Who ran an import, for the ADMIN and BRANCH history. */
export function importedBy(result: RawImportResult): string | null {
  return text(result.officerName) ?? text(result.importedByName) ?? text(result.createdByName);
}

export function importDate(result: RawImportResult): string | null {
  return text(result.createdAt) ?? text(result.importedAt) ?? text(result.completedAt);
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
