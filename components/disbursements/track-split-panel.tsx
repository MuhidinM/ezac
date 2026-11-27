"use client";

import { useState } from "react";

import { TrackSplitMeter } from "@/components/charts/split-bar";
import { ErrorAlert } from "@/components/dashboard/error-alert";
import { Panel } from "@/components/dashboard/panel";
import { TableMessageRow } from "@/components/dashboard/table-states";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useResource } from "@/lib/api/use-resource";
import { formatCount, formatEtb } from "@/lib/backoffice/format";
import { cn } from "@/lib/utils";
import { paymentDatesQuery } from "@/lib/zakat/payments";
import { rowShares, splitRowLabel, splitStatus, type TrackSplit } from "@/lib/zakat/track";

const API = "/bff/payments-admin/disbursements/track-split";

const GROUPS = [
  { value: "month", label: "By month" },
  { value: "branch", label: "By branch" },
] as const;

function Percent({ value, target }: { value: number | null; target: number }) {
  if (value === null) return <span className="text-black/60">—</span>;
  const off = splitStatus(value, target) !== "on-target";
  return <span className={cn("tabular-nums", off ? "font-medium text-amber-700" : "text-navy")}>{value}%</span>;
}

/**
 * The 30/70 split of paid payouts against the target (ADMIN, RR 25.3):
 * GET payments admin/disbursements/track-split. With `showTable`, the split
 * per Addis Ababa month or per branch underneath.
 */
export function TrackSplitPanel({
  dates,
  title = "Economic empowerment share",
  description,
  showTable = false,
  className,
}: {
  /** Inclusive yyyy-mm-dd range of the paid time; omitted for every payout. */
  dates?: { from: string; to: string };
  title?: string;
  description?: string;
  showTable?: boolean;
  className?: string;
}) {
  const [groupBy, setGroupBy] = useState<TrackSplit["groupBy"]>("month");
  const params = new URLSearchParams(dates ? paymentDatesQuery(dates) : "");
  params.set("groupBy", groupBy);
  const split = useResource<TrackSplit>(`${API}?${params.toString()}`);
  const data = split.data;
  const target = data?.targetEePercent ?? 30;

  return (
    <Panel
      className={className}
      title={title}
      description={description ?? "Paid payouts by track, against the target"}
      actions={
        showTable ? (
          <SegmentedControl size="sm" aria-label="Group the table" value={groupBy} onValueChange={setGroupBy} options={GROUPS} />
        ) : null
      }
    >
      <div className="space-y-5">
        <ErrorAlert error={split.error} onRetry={split.reload} />
        {split.isLoading && !data ? (
          <div className="h-28 animate-pulse rounded-lg bg-black/[0.03]" />
        ) : data ? (
          <TrackSplitMeter total={data.total} target={target} formatAmount={(value) => formatEtb(value, { compact: true })} />
        ) : null}
        {showTable && data ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-black/[0.015]">
                  <TableHead>{groupBy === "month" ? "Month" : "Branch"}</TableHead>
                  <TableHead className="text-right">EE paid</TableHead>
                  <TableHead className="text-right">Direct paid</TableHead>
                  <TableHead className="text-right">EE by amount</TableHead>
                  <TableHead className="text-right">EE by payouts</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.length === 0 ? (
                  <TableMessageRow colSpan={5}>No paid payouts in this period.</TableMessageRow>
                ) : (
                  data.rows.map((row, index) => {
                    const shares = rowShares(row);
                    return (
                      <TableRow key={`${splitRowLabel(row, data.groupBy ?? groupBy)}-${index}`}>
                        <TableCell className="font-medium text-navy">{splitRowLabel(row, data.groupBy ?? groupBy)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatEtb(row.ee?.amountEtb ?? 0)}
                          <span className="block text-xs text-black/60">{formatCount(row.ee?.count ?? 0)} payouts</span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatEtb(row.direct?.amountEtb ?? 0)}
                          <span className="block text-xs text-black/60">{formatCount(row.direct?.count ?? 0)} payouts</span>
                        </TableCell>
                        <TableCell className="text-right">
                          <Percent value={shares.byAmount} target={target} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Percent value={shares.byCount} target={target} />
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
