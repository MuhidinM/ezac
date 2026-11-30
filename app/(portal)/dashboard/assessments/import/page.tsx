"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, RefreshCw, Upload } from "lucide-react";

import {
  ImportCountsLine,
  ImportProblemAlert,
  ImportResultsTable,
  ImportStatusBadge,
  downloadImportFile,
} from "@/components/assessment/import-results";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { ErrorAlert } from "@/components/dashboard/error-alert";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { ListPagination } from "@/components/dashboard/list-pagination";
import { isFieldOfficer } from "@/components/dashboard/nav-config";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { RequireRole } from "@/components/dashboard/require-role";
import { TableMessageRow, TableSkeletonRows } from "@/components/dashboard/table-states";
import { BulkImportUpload } from "@/components/registration/bulk-import-upload";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiClient } from "@/lib/api/client";
import { idempotencyHeader, keepIdempotencyKey, newIdempotencyKey } from "@/lib/api/idempotency";
import type { PaginatedItems, SessionInfo } from "@/lib/api/types";
import { useResource } from "@/lib/api/use-resource";
import { useSession } from "@/lib/auth/use-session";
import {
  IMPORT_ACCEPT,
  IMPORT_BFF,
  countRows,
  importableCount,
  importFileProblem,
  importPageHref,
  isFailedImport,
  isProcessing,
  mapImportRows,
  templateUrl,
  uploadUrl,
  type ImportSummary,
  type RawImportResult,
} from "@/lib/backoffice/assessment-import";
import { formatCount } from "@/lib/backoffice/format";
import { formatDateTime } from "@/lib/beneficiary/format";

const PAGE_SIZE = 20;

export default function AssessmentImportPage() {
  return (
    <RequireRole audience={["hq", "branch"]}>
      <AssessmentImport />
    </RequireRole>
  );
}

function pageCopy(session: SessionInfo | null) {
  if (isFieldOfficer(session)) {
    return "Fill assessments offline in the Excel template, then upload it here. Valid rows become drafts you finish in the usual form.";
  }
  if (session?.isBranch) return "Excel imports by the field officers of your branch.";
  return "Excel imports of offline assessments by every field officer.";
}

function AssessmentImport() {
  const { session } = useSession();
  // Only field officers download the template and upload; everyone else sees the history.
  const officer = isFieldOfficer(session);

  return (
    <section className="space-y-6">
      <PageHeader
        title="Excel import"
        description={pageCopy(session)}
        back={{ href: "/dashboard/assessments", label: "Assessments" }}
      />
      {officer ? <OfficerImport /> : null}
      <ImportHistory showOfficer={!officer || (session?.isAdmin ?? false)} />
    </section>
  );
}

function OfficerImport() {
  const router = useRouter();
  const [assignedOnly, setAssignedOnly] = useState(true);
  const [templateBusy, setTemplateBusy] = useState(false);
  const [templateProblem, setTemplateProblem] = useState<unknown>(null);

  const [file, setFile] = useState<File | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkProblem, setCheckProblem] = useState<unknown>(null);
  const [check, setCheck] = useState<{ file: File; result: RawImportResult; imported: boolean } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProblemError, setImportProblemError] = useState<unknown>(null);
  // One key per import attempt, kept for a retry after a lost answer.
  const importKey = useRef<string | null>(null);
  // Answers for a file the officer has since replaced are dropped.
  const checkSeq = useRef(0);

  async function downloadTemplate() {
    setTemplateBusy(true);
    setTemplateProblem(null);
    try {
      await downloadImportFile(
        templateUrl(assignedOnly),
        "assessment-import-template.xlsx",
        "Couldn't download the template. Try again.",
      );
    } catch (error) {
      setTemplateProblem(error);
    } finally {
      setTemplateBusy(false);
    }
  }

  function upload(target: File, dryRun: boolean, key?: string) {
    const body = new FormData();
    body.append("file", target);
    return apiClient<RawImportResult>(uploadUrl(dryRun), {
      method: "POST",
      body,
      headers: key ? idempotencyHeader(key) : undefined,
    });
  }

  async function runCheck(target: File) {
    const seq = ++checkSeq.current;
    setChecking(true);
    setCheckProblem(null);
    setImportProblemError(null);
    setCheck(null);
    importKey.current = null;
    try {
      const result = await upload(target, true);
      if (seq === checkSeq.current) setCheck({ file: target, result, imported: false });
    } catch (error) {
      if (seq === checkSeq.current) setCheckProblem(error);
    } finally {
      if (seq === checkSeq.current) setChecking(false);
    }
  }

  function onFileSelect(next: File | null) {
    setFile(next);
    if (next) void runCheck(next);
    else {
      checkSeq.current += 1;
      setCheck(null);
      setCheckProblem(null);
      setImportProblemError(null);
      setChecking(false);
    }
  }

  /** The real import; the outcome (or its progress while PROCESSING) is on the import's own page. */
  async function runImport() {
    if (!check) return;
    setImporting(true);
    setImportProblemError(null);
    importKey.current ??= newIdempotencyKey();
    try {
      const result = await upload(check.file, false, importKey.current);
      importKey.current = null;
      if (result.importId) {
        router.push(importPageHref(result.importId));
        return;
      }
      // No id to open: show the outcome here.
      setCheck({ file: check.file, result, imported: true });
    } catch (error) {
      if (!keepIdempotencyKey(error)) importKey.current = null;
      setImportProblemError(error);
    } finally {
      setImporting(false);
    }
  }

  const rows = check ? mapImportRows(check.result.rows) : [];
  const counts = countRows(rows);
  // The dry run's counts say what the real import would create or update.
  const toImport = check ? importableCount(check.result.counts) : 0;
  const done = check?.imported ?? false;

  return (
    <>
      <Panel
        title="1. Download the template"
        description="Fill one row per household on the Data sheet. Use the dropdowns; don't rename sheets or columns."
      >
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-black/80">
            <input
              type="checkbox"
              checked={assignedOnly}
              onChange={(event) => setAssignedOnly(event.target.checked)}
              className="size-4 accent-brand"
            />
            Only my assigned households
          </label>
          <Button variant="outline" onClick={() => void downloadTemplate()} loading={templateBusy} loadingText="Downloading…">
            <Download />
            Download template
          </Button>
        </div>
        <p className="mt-2 text-xs text-black/60">
          {assignedOnly
            ? "The template lists the households you can assess now, ready to fill."
            : "An empty template: type each household's BIN."}
        </p>
        <ErrorAlert
          error={templateProblem}
          onRetry={() => void downloadTemplate()}
          title="Couldn't download the template"
          className="mt-3"
        />
      </Panel>

      <Panel
        title="2. Upload the filled file"
        description="We check every row first and nothing is saved until you confirm. One .xlsx file, up to 5 MB and 500 rows."
      >
        <BulkImportUpload
          onFileSelect={onFileSelect}
          disabled={checking || importing}
          accept={IMPORT_ACCEPT}
          validate={importFileProblem}
          label={file ? "Choose another file" : "Choose the Excel file"}
          hint={checking ? "Checking the file…" : null}
          file={file}
        />
        <ImportProblemAlert
          error={checkProblem}
          onDownloadTemplate={() => void downloadTemplate()}
          onRetry={file ? () => void runCheck(file) : undefined}
        />
      </Panel>

      {check ? (
        <Panel
          flush
          title={done ? "Imported" : "3. Check the rows"}
          description={
            done ? (
              "Each valid row is now a draft. Open it to finish and submit the assessment."
            ) : (
              <ImportCountsLine counts={check.result.counts} dryRun />
            )
          }
          actions={
            done ? null : (
              <Button onClick={() => setConfirmOpen(true)} disabled={toImport === 0 || importing}>
                <Upload />
                {toImport === 0
                  ? "No rows to import"
                  : `Import ${formatCount(toImport)} ${toImport === 1 ? "row" : "rows"}`}
              </Button>
            )
          }
        >
          {importProblemError ? (
            <div className="px-5 pt-4">
              <ImportProblemAlert
                error={importProblemError}
                onDownloadTemplate={() => void downloadTemplate()}
                onRetry={() => void runImport()}
              />
            </div>
          ) : null}
          {!done && counts.error > 0 ? (
            <div className="px-5 pt-4">
              <InlineAlert tone="warning">
                Rows with errors are left out. Fix them in your file and upload it again, or import the other rows now
                and upload the fixed rows later; rows already imported unchanged are skipped.
              </InlineAlert>
            </div>
          ) : null}
          <div className="pt-2">
            {/* Keyed by file, so a new upload starts on "All". */}
            <ImportResultsTable
              key={`${check.file.name}:${check.file.lastModified}:${check.file.size}`}
              rows={rows}
              dryRun={!done}
              draftHref={(id) => `/dashboard/assessments/${encodeURIComponent(id)}/edit`} />
          </div>
        </Panel>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Import ${formatCount(toImport)} ${toImport === 1 ? "row" : "rows"}?`}
        description={
          counts.error > 0
            ? `Each row becomes or updates a draft assessment. The ${formatCount(counts.error)} ${counts.error === 1 ? "row" : "rows"} with errors will not be imported.`
            : "Each row becomes or updates a draft assessment you finish and submit in the usual form."
        }
        confirmLabel="Import"
        onConfirm={async () => {
          // Problems show on the page with their next step, not in the dialog.
          setConfirmOpen(false);
          await runImport();
        }}
      />
    </>
  );
}

/** Import history: the officer's own, the branch's, or every import for ADMIN (scoped by the server). */
function ImportHistory({ showOfficer }: { showOfficer: boolean }) {
  const [page, setPage] = useState(1);
  const { data, error, isLoading, reload } = useResource<PaginatedItems<ImportSummary>>(
    `${IMPORT_BFF}/imports?page=${page}&limit=${PAGE_SIZE}`,
  );
  const items = data?.items ?? [];
  const columns = showOfficer ? 5 : 4;

  return (
    <Panel
      flush
      title="Import history"
      actions={
        <Button variant="outline" size="sm" onClick={reload} disabled={isLoading}>
          <RefreshCw />
          Refresh
        </Button>
      }
    >
      {error ? (
        <div className="px-5 pt-4">
          <ErrorAlert error={error} onRetry={reload} />
        </div>
      ) : null}
      <Table>
        <TableHeader>
          <TableRow className="bg-black/[0.015]">
            <TableHead className="pl-5">Started</TableHead>
            <TableHead>File</TableHead>
            {showOfficer ? <TableHead>Imported by</TableHead> : null}
            <TableHead>Status</TableHead>
            <TableHead className="pr-5">Rows</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading && items.length === 0 ? (
            <TableSkeletonRows colSpan={columns} />
          ) : items.length === 0 ? (
            <TableMessageRow colSpan={columns}>No imports yet.</TableMessageRow>
          ) : (
            items.map((item, index) => {
              const id = item.importId;
              return (
                <TableRow key={id ?? index} className="align-top">
                  <TableCell className="pl-5 text-sm">
                    {formatDateTime(item.createdAt)}
                    {item.finishedAt ? (
                      <p className="text-xs text-black/60">Finished {formatDateTime(item.finishedAt)}</p>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {id ? (
                      <Link href={importPageHref(id)} className="font-medium text-navy hover:underline">
                        {item.fileName ?? `Import #${id}`}
                      </Link>
                    ) : (
                      (item.fileName ?? "—")
                    )}
                    {item.templateVersion != null ? (
                      <p className="text-xs text-black/60">Template {item.templateVersion}</p>
                    ) : null}
                  </TableCell>
                  {showOfficer ? (
                    <TableCell className="text-sm">
                      {item.importedByName ?? "—"}
                      {item.branchName ? <p className="text-xs text-black/60">{item.branchName}</p> : null}
                    </TableCell>
                  ) : null}
                  <TableCell className="whitespace-normal">
                    <ImportStatusBadge status={item.status} dryRun={item.dryRun} />
                    {isFailedImport(item.status) && item.failureReason ? (
                      <p className="mt-1 text-xs text-rose-700">{item.failureReason}</p>
                    ) : null}
                  </TableCell>
                  <TableCell className="pr-5 whitespace-normal">
                    <ImportCountsLine counts={item.counts} processing={isProcessing(item.status)} />
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
      <ListPagination
        page={page}
        pageSize={PAGE_SIZE}
        totalItems={data?.pagination.totalItems ?? 0}
        totalPages={data?.pagination.totalPages ?? 1}
        disabled={isLoading}
        onPageChange={setPage}
      />
    </Panel>
  );
}
