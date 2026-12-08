"use client";

import { Banknote, Layers, Sprout, HandHeart } from "lucide-react";

import { Funnel } from "@/components/charts/funnel";
import { Lollipop } from "@/components/charts/lollipop";
import { CATEGORICAL, STATUS } from "@/components/charts/palette";
import { SplitBar } from "@/components/charts/split-bar";
import { StatTile, formatCompact } from "@/components/charts/stat-tile";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { Panel } from "@/components/dashboard/panel";
import { Badge } from "@/components/ui/badge";
import { useResource } from "@/lib/api/use-resource";
import {
  branchRows,
  eeShare,
  type EeKeyCount,
  type EeReport,
  formatShare,
  readinessParts,
  unbranched,
} from "@/lib/backoffice/ee-report";
import { formatCount, formatEtb } from "@/lib/backoffice/format";
import { EE_ACTIVITY_TYPE, EE_PREFERRED_MODE, EE_SUPPORT_NEEDED, labelFor, type Option } from "@/lib/backoffice/options";

const EE_COLOR = CATEGORICAL[0];
const DIRECT_COLOR = CATEGORICAL[2];

/** The report is today's state: it ignores the Overview's dates. */
function Now() {
  return (
    <Badge tone="neutral" title="Today's figures, not limited to the date range above">
      Now
    </Badge>
  );
}

function ranked(items: EeKeyCount[] | undefined, labels: Option[]) {
  // The backend keeps a fixed key order (other last), so the bars don't move.
  return (items ?? []).map((item) => ({ key: item.key, label: labelFor(labels, item.key), value: item.count }));
}

/** Pooled or paid households per branch: Economic empowerment and Direct assistance side by side. */
function BranchBars({ households }: { households: EeReport["households"] }) {
  const rows = branchRows(households.byBranch);
  const missing = unbranched(households);
  if (rows.length === 0) return <p className="py-6 text-center text-sm text-black/60">No pooled households yet.</p>;
  const widest = Math.max(...rows.map((row) => row.total));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-4 text-xs text-black/70">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: EE_COLOR }} aria-hidden="true" />
          Economic empowerment
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: DIRECT_COLOR }} aria-hidden="true" />
          Direct assistance
        </span>
      </div>
      <ul className="space-y-2.5" aria-label="Pooled households per branch by assistance category">
        {rows.map((row) => (
          <li key={row.key} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-sm">
            <span className="truncate text-black/80" title={row.name}>
              {row.name}
            </span>
            <span
              role="img"
              aria-label={`${row.name}: Economic empowerment ${formatCount(row.ee)}, Direct assistance ${formatCount(row.direct)}`}
              className="flex h-2.5 gap-[2px]"
              style={{ width: `${Math.max(4, (row.total / widest) * 100)}%` }}
            >
              {row.ee > 0 ? (
                <span className="h-full min-w-[3px] first:rounded-s-full last:rounded-e-full" style={{ flexGrow: row.ee, flexBasis: 0, backgroundColor: EE_COLOR }} />
              ) : null}
              {row.direct > 0 ? (
                <span
                  className="h-full min-w-[3px] first:rounded-s-full last:rounded-e-full"
                  style={{ flexGrow: row.direct, flexBasis: 0, backgroundColor: DIRECT_COLOR }}
                />
              ) : null}
            </span>
            <span className="text-xs tabular-nums text-black/70">
              {formatCount(row.ee)} · {formatCount(row.direct)}
            </span>
          </li>
        ))}
      </ul>
      {missing > 0 ? <p className="text-xs text-black/60">{formatCount(missing)} more with no branch.</p> : null}
    </div>
  );
}

/**
 * The Economic empowerment report (GET /analytics/economic-empowerment):
 * pooled and paid households by Assistance category, the readiness of
 * assessed households, and what interested households want to do. Today's
 * state, so it follows the region but not the dates. Paid payouts against
 * the 30/70 target are the separate "30/70 split" panel.
 */
export function EeSection({ region }: { region: string }) {
  const query = region ? `?region=${encodeURIComponent(region)}` : "";
  const report = useResource<EeReport>(`/bff/backoffice/analytics/economic-empowerment${query}`);
  const data = report.data;
  const loading = !data && !report.error;
  const households = data?.households;
  const readiness = data?.readiness;
  const activities = data?.activities;
  const capital = activities?.capitalRequested;
  const share = eeShare(households);
  const rated = readinessParts(readiness);

  return (
    <section aria-labelledby="ee-section-title" className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="ee-section-title" className="text-lg font-semibold text-navy">
          Economic empowerment
        </h2>
        <Now />
      </div>

      {report.error ? (
        <InlineAlert>{report.error.message}</InlineAlert>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              label="Pooled or paid households"
              value={formatCompact(households?.categorised)}
              hint="Each in one assistance category"
              icon={Layers}
              loading={loading}
            />
            <StatTile
              label="Economic empowerment"
              value={formatCompact(households?.economicEmpowerment)}
              hint={households ? `${formatShare(share)} of pooled or paid households` : undefined}
              icon={Sprout}
              loading={loading}
            />
            <StatTile
              label="Direct assistance"
              value={formatCompact(households?.directAssistance)}
              hint="Includes households pooled before categories existed"
              icon={HandHeart}
              loading={loading}
            />
            <StatTile
              label="Capital requested"
              value={capital ? formatEtb(capital.totalEtb, { compact: true }) : "—"}
              hint={
                capital && capital.households > 0
                  ? `${formatCount(capital.households)} households, ${formatEtb(capital.averageEtb, { compact: true })} on average`
                  : capital
                    ? "No household has given an amount"
                    : undefined
              }
              icon={Banknote}
              loading={loading}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Panel className="lg:col-span-7" title="By branch" description="Pooled or paid households in each category">
              {households ? <BranchBars households={households} /> : <div className="h-40 animate-pulse rounded-lg bg-black/[0.03]" />}
            </Panel>
            <Panel className="lg:col-span-5" title="Readiness" description="Each household's current assessment, submitted or decided">
              {readiness ? (
                <div className="space-y-5">
                  <Funnel
                    label="Economic empowerment readiness"
                    stages={[
                      { key: "assessed", label: "Assessed", value: readiness.assessed },
                      { key: "interested", label: "Interested", value: readiness.interested },
                      { key: "ready", label: "Ready", value: rated.ready },
                    ]}
                  />
                  <SplitBar
                    label="Interested households by readiness"
                    parts={[
                      { key: "ready", label: "Ready", value: rated.ready, color: STATUS.good },
                      { key: "needsTraining", label: "Needs training", value: rated.needsTraining, color: STATUS.waiting },
                      { key: "notSuitable", label: "Not suitable", value: rated.notSuitable, color: STATUS.bad },
                      ...(rated.notRated > 0 ? [{ key: "notRated", label: "Not rated", value: rated.notRated, color: STATUS.neutral }] : []),
                    ]}
                    emptyText="No interested households yet."
                  />
                  <p className="border-t border-black/[0.06] pt-3 text-xs text-black/60">
                    {formatCount(readiness.notInterested)} not interested, {formatCount(readiness.notAnswered)} did not answer.
                  </p>
                </div>
              ) : (
                <div className="h-64 animate-pulse rounded-lg bg-black/[0.03]" />
              )}
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="Activities" description="What interested households want to do">
              <Lollipop
                label="Interested households by activity"
                items={ranked(activities?.byActivityType, EE_ACTIVITY_TYPE)}
                color={EE_COLOR}
                max={9}
                emptyText="No interested households yet."
              />
            </Panel>
            <Panel title="Support needed" description="A household can count more than once">
              <Lollipop
                label="Interested households by support needed"
                items={ranked(activities?.bySupportNeeded, EE_SUPPORT_NEEDED)}
                color={CATEGORICAL[4]}
                emptyText="No interested households yet."
              />
            </Panel>
            <Panel title="Individual or group" description="How interested households want to work">
              <SplitBar
                size="tall"
                label="Interested households by preferred mode"
                parts={ranked(activities?.byPreferredMode, EE_PREFERRED_MODE)}
                emptyText="No interested households yet."
              />
            </Panel>
          </div>
        </>
      )}
    </section>
  );
}
