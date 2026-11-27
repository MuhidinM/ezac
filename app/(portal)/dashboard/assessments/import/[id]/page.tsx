"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { RefreshCw } from "lucide-react";

import {
  ErrorReportButton,
  ImportCountsLine,
  ImportResultsTable,
  ImportStatusBadge,
} from "@/components/assessment/import-results";
import { useBreadcrumbLabel } from "@/components/dashboard/dashboard-header";
import { ErrorAlert } from "@/components/dashboard/error-alert";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { isFieldOfficer } from "@/components/dashboard/nav-config";
import { PageHeader } from "@/components/dashboard/page-header";
import { DetailList, Panel } from "@/components/dashboard/panel";
import { RequireRole } from "@/components/dashboard/require-role";
import { DetailSkeleton } from "@/components/dashboard/skeletons";
import { Button } from "@/components/ui/button";
import { useResource } from "@/lib/api/use-resource";
import { useSession } from "@/lib/auth/use-session";
import {
  IMPORT_POLL_MS,
  errorReportUrl,
  importCounts,
  importDate,
  importedBy,
  importUrl,
  isFailedImport,
  isProcessing,
  mapImportRows,
  type RawImportResult,
} from "@/lib/backoffice/assessment-import";
import { formatDateTime } from "@/lib/beneficiary/format";

export default function AssessmentImportDetailPage() {
  return (
    <RequireRole audience={["hq", "branch"]}>
      <ImportDetail />
    </RequireRole>
  );
}

function ImportDetail() {
  const { id } = useParams<{ id: string }>();
  const { session } = useSession();
  const { data, error, isLoading, reload } = useResource<RawImportResult>(importUrl(id));
  const processing = isProcessing(data?.status);
  useBreadcrumbLabel(data ? (data.fileName ?? `Import #${id}`) : null);

  // 202 PROCESSING: ask again until the server has finished. A failed poll
  // stops here; Retry (or coming back online) starts it again.
  useEffect(() => {
    if (!processing || isLoading || error) return;
    const timer = window.setTimeout(reload, IMPORT_POLL_MS);
    return () => window.clearTimeout(timer);
  }, [processing, isLoading, error, reload]);

  const back = { href: "/dashboard/assessments/import", label: "Excel import" };

  if (isLoading && !data) return <DetailSkeleton side={false} />;

  if (!data) {
    return (
      <section className="space-y-6">
        <PageHeader title="Excel import" back={back} />
        {error?.status === 404 ? (
          <InlineAlert>This import doesn&apos;t exist or isn&apos;t yours to see. Find it in the import history.</InlineAlert>
        ) : (
          <ErrorAlert error={error} onRetry={reload} fallback="The import couldn't be loaded." />
        )}
      </section>
    );
  }

  const rows = mapImportRows(data.rows);
  const counts = importCounts(data);
  // The officer finishes each draft in the wizard; everyone else reads it.
  const officer = isFieldOfficer(session) && !session?.isAdmin;
  const draftHref = (assessmentId: string) =>
    officer
      ? `/dashboard/assessments/${encodeURIComponent(assessmentId)}/edit`
      : `/dashboard/assessments/${encodeURIComponent(assessmentId)}`;
  const hasProblems = (counts.error ?? 1) > 0 || (counts.warning ?? 0) > 0;

  return (
    <section className="space-y-6">
      <PageHeader
        title={data.fileName ?? `Import #${id}`}
        meta={<ImportStatusBadge status={data.status} dryRun={data.dryRun} />}
        back={back}
        actions={
          <>
            {hasProblems && !processing ? <ErrorReportButton url={errorReportUrl(id)} importId={id} /> : null}
            <Button variant="outline" onClick={reload} disabled={isLoading}>
              <RefreshCw />
              Refresh
            </Button>
          </>
        }
      />

      <ErrorAlert error={error} onRetry={reload} title="Couldn't refresh the import" />
      {processing ? (
        <InlineAlert tone="info" title="Importing…">
          The server is still creating the drafts. This page updates by itself; you can also leave and come back later.
        </InlineAlert>
      ) : isFailedImport(data.status) ? (
        <InlineAlert title="The import failed">
          No drafts were created from the rows that failed. Download the error report to see why.
        </InlineAlert>
      ) : null}

      <Panel>
        <DetailList
          items={[
            { label: "Date", value: formatDateTime(importDate(data)) },
            { label: "Imported by", value: importedBy(data) ?? "—" },
            { label: "Rows", value: <ImportCountsLine counts={counts} /> },
          ]}
        />
      </Panel>

      {rows.length > 0 || !processing ? (
        <Panel flush title="Rows" description="Each valid row became a draft. Rows with errors were left out.">
          <ImportResultsTable rows={rows} draftHref={draftHref} />
        </Panel>
      ) : null}
    </section>
  );
}
