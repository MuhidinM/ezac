"use client";

import { type FormEvent, useRef, useState } from "react";
import { Archive, FileText, Pencil, Plus, Send } from "lucide-react";

import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { ErrorAlert } from "@/components/dashboard/error-alert";
import { FormField } from "@/components/dashboard/form-field";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { RequireRole } from "@/components/dashboard/require-role";
import { TableMessageRow, TableSkeletonRows } from "@/components/dashboard/table-states";
import { adminMediaSrc } from "@/components/zakat/content/media";
import type { ReportAdmin } from "@/components/zakat/content/types";
import { VersionConflictAlert } from "@/components/zakat/content/version-conflict-alert";
import { staffRef } from "@/components/zakat/staff-ref";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { apiClient } from "@/lib/api/client";
import { idempotencyHeader, keepIdempotencyKey, newIdempotencyKey } from "@/lib/api/idempotency";
import { errorMessage, isVersionConflict } from "@/lib/api/errors";
import { useResource } from "@/lib/api/use-resource";
import { formatBytes } from "@/lib/backoffice/format";
import { formatDateTime } from "@/lib/beneficiary/format";

const API = "/bff/zakat-admin/impact/reports";
const MAX_BYTES = 20 * 1024 * 1024;

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Draft", tone: "warning" },
  PUBLISHED: { label: "Published", tone: "success" },
  ARCHIVED: { label: "Archived", tone: "neutral" },
};

export default function ImpactReportsAdminPage() {
  return (
    <RequireRole audience={["admin"]}>
      <ImpactReportsAdmin />
    </RequireRole>
  );
}

function ImpactReportsAdmin() {
  // Plain array, newest first (not paginated).
  const { data, error, isLoading, reload } = useResource<ReportAdmin[]>(API);
  const reports = data ?? [];
  const [editing, setEditing] = useState<ReportAdmin | "new" | null>(null);
  const [action, setAction] = useState<{ report: ReportAdmin; kind: "publish" | "archive" } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <section className="space-y-6">
      <PageHeader
        title="Impact reports"
        description="PDF reports listed on the public Transparency › Reports page. New reports start as drafts and appear publicly once published."
        actions={
          <Button onClick={() => setEditing("new")}>
            <Plus />
            New report
          </Button>
        }
      />

      {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}

      <Panel flush>
        {error ? (
          <div className="px-5 pt-4">
            <ErrorAlert error={error} onRetry={reload} />
          </div>
        ) : null}
        <Table>
          <TableHeader>
            <TableRow className="bg-black/[0.015]">
              <TableHead className="pl-5">Report</TableHead>
              <TableHead>Period</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Published</TableHead>
              <TableHead className="pr-5 text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && reports.length === 0 ? (
              <TableSkeletonRows colSpan={5} />
            ) : reports.length === 0 ? (
              <TableMessageRow colSpan={5}>No reports yet. Upload a PDF to create the first one.</TableMessageRow>
            ) : (
              reports.map((report) => {
                const status = STATUS[report.status] ?? { label: report.status, tone: "neutral" as const };
                return (
                  <TableRow key={report.id}>
                    <TableCell className="pl-5">
                      <span className="flex items-start gap-3">
                        <FileText className="mt-0.5 size-4 shrink-0 text-black/40" />
                        <span className="min-w-0">
                          {(report.adminFileUrl ?? report.fileUrl) ? (
                            // The admin route also serves a draft's PDF; the public one is 404 for drafts.
                            <a href={adminMediaSrc(report.adminFileUrl ?? report.fileUrl) ?? undefined} target="_blank" rel="noopener noreferrer" className="font-medium text-navy hover:underline">
                              {report.title}
                            </a>
                          ) : (
                            <span className="font-medium text-navy">{report.title}</span>
                          )}
                          <span className="block max-w-md truncate text-xs text-black/60">
                            {[report.summary, formatBytes(report.sizeBytes)].filter(Boolean).join(" · ") || "—"}
                          </span>
                          {report.createdBy || report.createdByName ? (
                            <span className="block text-xs text-black/60">Added by {staffRef(report.createdBy, report.createdByName)}</span>
                          ) : null}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell>{report.period ?? "—"}</TableCell>
                    <TableCell>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </TableCell>
                    <TableCell>{formatDateTime(report.publishedAt)}</TableCell>
                    <TableCell className="pr-5">
                      <span className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(report)}>
                          <Pencil />
                          Edit
                        </Button>
                        {report.status === "PUBLISHED" ? (
                          <Button size="sm" variant="ghost" onClick={() => setAction({ report, kind: "archive" })}>
                            <Archive />
                            Archive
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => setAction({ report, kind: "publish" })}>
                            <Send />
                            {report.status === "ARCHIVED" ? "Republish" : "Publish"}
                          </Button>
                        )}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Panel>

      <ReportDialog
        key={editing === "new" ? "new" : (editing?.id ?? "closed")}
        report={editing === "new" ? null : editing}
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        onReload={() => {
          setEditing(null);
          reload();
        }}
        onSaved={(created) => {
          setNotice(
            created
              ? "Draft created. Publish it when it's ready to go public."
              : "Report updated. Published reports show the change straight away.",
          );
          reload();
        }}
      />

      <ConfirmDialog
        open={action !== null}
        onOpenChange={(open) => (open ? null : setAction(null))}
        title={action?.kind === "publish" ? "Publish this report?" : "Archive this report?"}
        description={
          action?.kind === "publish"
            ? `"${action.report.title}" will appear on the public reports page.`
            : `"${action?.report.title}" will be removed from the public reports page.`
        }
        confirmLabel={action?.kind === "publish" ? "Publish" : "Archive"}
        destructive={action?.kind === "archive"}
        onConfirm={async () => {
          if (!action) return;
          await apiClient(`${API}/${encodeURIComponent(action.report.id)}/${action.kind}`, { method: "POST" });
          setNotice(action.kind === "publish" ? "Report published." : "Report archived.");
          reload();
        }}
      />
    </section>
  );
}

function ReportDialog({
  report,
  open,
  onOpenChange,
  onReload,
  onSaved,
}: {
  report: ReportAdmin | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Close and load the list again (after someone else changed the report). */
  onReload: () => void;
  onSaved: (created: boolean) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const createKey = useRef(newIdempotencyKey());
  const [title, setTitle] = useState(report?.title ?? "");
  const [period, setPeriod] = useState(report?.period ?? "");
  const [summary, setSummary] = useState(report?.summary ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setConflict(false);
    if (!file && !report?.fileMediaId) {
      setError("Choose the PDF file.");
      return;
    }
    if (file && file.type !== "application/pdf") {
      setError("Reports must be PDF files.");
      return;
    }
    if (file && file.size > MAX_BYTES) {
      setError("The PDF must be 20 MB or smaller.");
      return;
    }
    setIsSaving(true);
    try {
      // 1. Upload a new PDF if one was picked, 2. create or replace the report (PUT takes the same body).
      let fileMediaId = report?.fileMediaId ?? null;
      if (file) {
        const body = new FormData();
        body.append("file", file);
        const media = await apiClient<{ id: string; url: string }>("/bff/zakat-admin/media/documents", {
          method: "POST",
          body,
        });
        fileMediaId = media.id;
      }
      await apiClient(report ? `${API}/${encodeURIComponent(report.id)}` : API, {
        method: report ? "PUT" : "POST",
        body: JSON.stringify({
          title: title.trim(),
          period: period.trim(),
          summary: summary.trim() || null,
          fileMediaId,
          // An edit sends the loaded version; a stale one is refused (409).
          ...(report ? { version: report.version } : {}),
        }),
        // A retry after a timeout must not create the report twice (B8).
        headers: report ? undefined : idempotencyHeader(createKey.current),
      });
      createKey.current = newIdempotencyKey();
      setTitle("");
      setPeriod("");
      setSummary("");
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      onOpenChange(false);
      onSaved(!report);
    } catch (saveError) {
      if (!keepIdempotencyKey(saveError)) createKey.current = newIdempotencyKey();
      if (isVersionConflict(saveError)) {
        setConflict(true);
        return;
      }
      setError(errorMessage(saveError, "Couldn't save the report"));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <form method="post" onSubmit={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-navy">{report ? "Edit report" : "New impact report"}</DialogTitle>
            <DialogDescription>
              {report
                ? "Changes apply straight away, also to a published report."
                : "Upload the PDF; the report is saved as a draft until you publish it."}
            </DialogDescription>
          </DialogHeader>
          {conflict ? <VersionConflictAlert onReload={onReload} /> : null}
          {error ? <InlineAlert>{error}</InlineAlert> : null}
          <FormField label="Title" htmlFor="report-title" required>
            <Input id="report-title" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Annual report 1447" required />
          </FormField>
          <FormField label="Period" htmlFor="report-period" required>
            <Input id="report-period" maxLength={100} value={period} onChange={(e) => setPeriod(e.target.value)} placeholder="1447 AH, Q1 2026…" required />
          </FormField>
          <FormField label="Summary" htmlFor="report-summary" hint="Optional, shown under the title">
            <Textarea id="report-summary" maxLength={1000} value={summary} onChange={(e) => setSummary(e.target.value)} />
          </FormField>
          <FormField
            label="PDF file"
            htmlFor="report-file"
            required={!report}
            hint={report ? "Optional: pick a new PDF to replace the current one (up to 20 MB)" : "PDF only, up to 20 MB"}
          >
            {(control) => (
              <input
                id={control.id}
                aria-describedby={control["aria-describedby"]}
                aria-invalid={control["aria-invalid"]}
                aria-required={control["aria-required"]}
                ref={fileRef}
                type="file"
                accept="application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-black/60 file:mr-3 file:rounded-md file:border-0 file:bg-navy file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-white"
              />
            )}
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSaving}>
              {isSaving ? "Saving…" : report ? "Save changes" : "Create draft"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
