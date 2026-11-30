"use client";

import { useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";

import { downloadName, exportError, saveBlob } from "@/components/assessment/csv-export";
import { ErrorAlert } from "@/components/dashboard/error-alert";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { TableMessageRow } from "@/components/dashboard/table-states";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  countRows,
  filterRows,
  importPageHref,
  importProblem,
  type ImportCounts,
  type ImportRow,
  type RowFilter,
  type RowIssue,
  type RowKind,
} from "@/lib/backoffice/assessment-import";
import { formatCount } from "@/lib/backoffice/format";

/** A row's status; a dry run says what would happen. */
const ROW_KIND: Record<RowKind, { label: string; dryRunLabel: string; tone: BadgeTone }> = {
  created: { label: "Created", dryRunLabel: "New draft", tone: "success" },
  updated: { label: "Updated", dryRunLabel: "Updates draft", tone: "info" },
  skipped: { label: "Skipped", dryRunLabel: "Skipped", tone: "neutral" },
  error: { label: "Error", dryRunLabel: "Error", tone: "danger" },
};

const FILTERS: { value: RowFilter; label: string; dryRunLabel?: string }[] = [
  { value: "all", label: "All" },
  { value: "created", label: "Created", dryRunLabel: "New" },
  { value: "updated", label: "Updated", dryRunLabel: "Updates" },
  { value: "skipped", label: "Skipped" },
  { value: "error", label: "Errors" },
  { value: "warnings", label: "With warnings" },
];

/** The import's own status: PROCESSING, COMPLETED or FAILED. */
export function ImportStatusBadge({ status, dryRun }: { status?: string | null; dryRun?: boolean | null }) {
  if (dryRun) return <Badge tone="neutral">Checked only</Badge>;
  if (status === "PROCESSING") return <Badge tone="info">Processing</Badge>;
  if (status === "FAILED") return <Badge tone="danger">Failed</Badge>;
  if (status === "COMPLETED") return <Badge tone="success">Completed</Badge>;
  return <Badge tone="neutral">{status ?? "—"}</Badge>;
}

/**
 * Totals in one line. While PROCESSING only the file's row count is final
 * (the others stay 0 until the end); a dry run says what would happen.
 */
export function ImportCountsLine({
  counts,
  dryRun = false,
  processing = false,
}: {
  counts: ImportCounts;
  dryRun?: boolean;
  processing?: boolean;
}) {
  const parts: { label: string; value: number; className?: string }[] = [
    { label: "rows", value: counts.rows },
    ...(processing
      ? []
      : [
          { label: dryRun ? "to create" : "created", value: counts.created, className: "text-emerald-700" },
          { label: dryRun ? "to update" : "updated", value: counts.updated, className: "text-navy" },
          { label: dryRun ? "to skip" : "skipped", value: counts.skipped },
          { label: "with errors", value: counts.errors, className: "text-rose-700" },
        ]),
  ];
  const shown = parts.filter((part, index) => index === 0 || part.value > 0);
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm tabular-nums">
      {shown.map((part) => (
        <span key={part.label} className={part.className}>
          <span className="font-medium">{formatCount(part.value)}</span> {part.label}
        </span>
      ))}
    </span>
  );
}

function IssueList({ issues, className }: { issues: RowIssue[]; className: string }) {
  return (
    <ul className={`space-y-0.5 text-sm ${className}`}>
      {issues.map((issue, index) => (
        <li key={index}>
          {issue.label ? <span className="font-medium">{issue.label}: </span> : null}
          {issue.message}
        </li>
      ))}
    </ul>
  );
}

/**
 * The per-row report of a dry run or an import, with a status filter.
 * `draftHref` links each created draft; leave it out for a dry run.
 */
export function ImportResultsTable({
  rows,
  draftHref,
  dryRun = false,
}: {
  rows: ImportRow[];
  draftHref?: (assessmentId: string) => string;
  dryRun?: boolean;
}) {
  const [filter, setFilter] = useState<RowFilter>("all");
  const counts = countRows(rows);
  const shown = filterRows(rows, filter);
  const withDrafts = !!draftHref && rows.some((row) => row.assessmentId);
  const columns = withDrafts ? 5 : 4;

  return (
    <Tabs value={filter} onValueChange={(value) => setFilter(value as RowFilter)}>
      <TabsList aria-label="Row status">
        {FILTERS.filter((item) => item.value === "all" || counts[item.value] > 0 || item.value === filter).map((item) => (
          <TabsTrigger key={item.value} value={item.value}>
            {dryRun ? (item.dryRunLabel ?? item.label) : item.label}
            <span className="ml-1.5 text-xs text-black/50 tabular-nums">
              {formatCount(item.value === "all" ? counts.total : counts[item.value])}
            </span>
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value={filter}>
        <Table>
          <TableHeader>
            <TableRow className="bg-black/[0.015]">
              <TableHead className="w-16 pl-5">Row</TableHead>
              <TableHead>BIN</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className={withDrafts ? undefined : "pr-5"}>Messages</TableHead>
              {withDrafts ? <TableHead className="pr-5">Draft</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.length === 0 ? (
              <TableMessageRow colSpan={columns}>
                {rows.length === 0 ? "The file has no rows." : "No rows with this status."}
              </TableMessageRow>
            ) : (
              shown.map((row) => (
                <TableRow key={row.key} className="align-top">
                  <TableCell className="pl-5 tabular-nums">{row.row ?? "—"}</TableCell>
                  <TableCell>
                    <span className="font-mono text-sm">{row.bin ?? "—"}</span>
                  </TableCell>
                  <TableCell>
                    <Badge tone={ROW_KIND[row.kind].tone}>
                      {dryRun ? ROW_KIND[row.kind].dryRunLabel : ROW_KIND[row.kind].label}
                    </Badge>
                  </TableCell>
                  <TableCell className={`whitespace-normal ${withDrafts ? "" : "pr-5"}`}>
                    {row.errors.length === 0 && row.warnings.length === 0 ? (
                      <span className="text-sm text-black/50">
                        {row.kind === "skipped" ? "Already imported, unchanged" : "—"}
                      </span>
                    ) : (
                      <div className="space-y-1">
                        <IssueList issues={row.errors} className="text-rose-700" />
                        <IssueList issues={row.warnings} className="text-amber-800" />
                      </div>
                    )}
                  </TableCell>
                  {withDrafts ? (
                    <TableCell className="pr-5">
                      {row.assessmentId && draftHref ? (
                        <Link href={draftHref(row.assessmentId)} className="text-sm font-medium text-navy hover:underline">
                          Open draft
                        </Link>
                      ) : (
                        <span className="text-black/50">—</span>
                      )}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TabsContent>
    </Tabs>
  );
}

/** Fetch a file through the BFF and save it; throws an ApiError the page can show. */
export async function downloadImportFile(url: string, fallbackName: string, failure: string) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw await exportError(response, failure);
  saveBlob(await response.blob(), downloadName(response.headers.get("Content-Disposition"), fallbackName));
}

/** "Download error report": the uploaded rows with Status and Errors columns. */
export function ErrorReportButton({ url, importId }: { url: string; importId: string }) {
  const [isWorking, setIsWorking] = useState(false);
  const [problem, setProblem] = useState<unknown>(null);

  async function download() {
    setIsWorking(true);
    setProblem(null);
    try {
      await downloadImportFile(url, `import-${importId}-errors.xlsx`, "Couldn't download the error report. Try again.");
    } catch (error) {
      setProblem(error);
    } finally {
      setIsWorking(false);
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => void download()} loading={isWorking} loadingText="Downloading…">
        <Download />
        Download error report
      </Button>
      {problem ? (
        <ErrorAlert error={problem} onRetry={() => void download()} title="Couldn't download the error report" className="basis-full" />
      ) : null}
    </>
  );
}

/**
 * A refused upload in plain words, with the next step: the new template for
 * TEMPLATE_OUTDATED, the earlier import for a duplicate file. Other errors
 * (offline, session ended, 5xx) go to ErrorAlert with Retry.
 */
export function ImportProblemAlert({
  error,
  onDownloadTemplate,
  onRetry,
}: {
  error: unknown;
  onDownloadTemplate?: () => void;
  onRetry?: () => void;
}) {
  if (error === null || error === undefined) return null;
  const problem = importProblem(error);
  if (!problem) return <ErrorAlert error={error} onRetry={onRetry} title="The file couldn't be checked" />;

  const action =
    problem.offerTemplate && onDownloadTemplate ? (
      <Button type="button" variant="outline" size="sm" onClick={onDownloadTemplate}>
        <Download />
        Download the new template
      </Button>
    ) : problem.duplicateOf ? (
      <Button asChild variant="outline" size="sm">
        <Link href={importPageHref(problem.duplicateOf)}>Open the earlier import</Link>
      </Button>
    ) : undefined;

  return (
    <InlineAlert tone={problem.duplicateOf !== undefined ? "warning" : "error"} title="The file wasn't imported" action={action}>
      {problem.message}
    </InlineAlert>
  );
}
