import type { PoolTrack } from "@/lib/api/backoffice-types";
import { ApiError } from "@/lib/api/errors";
import type { ApiWarning } from "@/lib/api/warnings";

/**
 * The 30/70 track (RR 25.3): each pooled household and its payouts are
 * Economic empowerment (EE) or Direct assistance. Pure, so it is unit-tested.
 */

export type { PoolTrack } from "@/lib/api/backoffice-types";

export const DEFAULT_TRACK: PoolTrack = "DIRECT_ASSISTANCE";

/** The backend warns when the EE share is more than this many points from the target. */
export const SPLIT_TOLERANCE_POINTS = 5;

export const SPLIT_WARNING = "TRACK_SPLIT_OFF_TARGET";

/** One side of a row of GET /admin/disbursements/track-split. */
export type TrackTotals = { count: number; amountEtb: number };

export type TrackSplitRow = {
  ee: TrackTotals;
  direct: TrackTotals;
  eePercentByAmount?: number | null;
  eePercentByCount?: number | null;
  /** The group: the RR doesn't name the field, so the likely names are all read (splitRowLabel). */
  month?: string | null;
  period?: string | null;
  branchName?: string | null;
  branch?: string | null;
  key?: string | null;
  label?: string | null;
};

export type TrackSplit = {
  targetEePercent: number;
  groupBy: "month" | "branch";
  from?: string | null;
  to?: string | null;
  rows: TrackSplitRow[];
  total: TrackSplitRow;
};

/** GET/PUT /admin/disbursements/track-target. */
export type TrackTarget = {
  eePercent: number;
  version: number;
  updatedBy?: string | null;
  updatedByName?: string | null;
  updatedAt?: string | null;
};

function amount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

/** EE's share of the two, in percent (one decimal), or null when both are zero. */
export function eeShare(ee: number, direct: number): number | null {
  const total = amount(ee) + amount(direct);
  if (total === 0) return null;
  return Math.round((amount(ee) / total) * 1000) / 10;
}

/**
 * A row's EE share by amount and by count: the backend's figure when it sent
 * one, else worked out from the totals.
 */
export function rowShares(row: Pick<TrackSplitRow, "ee" | "direct" | "eePercentByAmount" | "eePercentByCount"> | null | undefined) {
  if (!row) return { byAmount: null, byCount: null };
  const given = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  const hasAny = amount(row.ee?.count) + amount(row.direct?.count) + amount(row.ee?.amountEtb) + amount(row.direct?.amountEtb) > 0;
  return {
    byAmount: hasAny ? (given(row.eePercentByAmount) ?? eeShare(row.ee?.amountEtb, row.direct?.amountEtb)) : null,
    byCount: hasAny ? (given(row.eePercentByCount) ?? eeShare(row.ee?.count, row.direct?.count)) : null,
  };
}

export type SplitStatus = "on-target" | "under" | "over";

/** Where an EE share stands against the target, with the backend's 5-point tolerance. */
export function splitStatus(actual: number | null, target: number, tolerance = SPLIT_TOLERANCE_POINTS): SplitStatus | null {
  if (actual === null) return null;
  if (actual < target - tolerance) return "under";
  if (actual > target + tolerance) return "over";
  return "on-target";
}

/** "Nov 2026" for a month row, the branch for a branch row. */
export function splitRowLabel(row: TrackSplitRow, groupBy: TrackSplit["groupBy"]): string {
  if (groupBy === "branch") return row.branchName ?? row.branch ?? row.label ?? row.key ?? "No branch";
  const raw = row.month ?? row.period ?? row.key ?? row.label ?? "";
  const match = /^(\d{4})-(\d{2})/.exec(raw);
  if (!match) return raw || "—";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

/** Why a typed EE target can't be saved (PUT takes a whole number 0-100), or null when it can. */
export function trackTargetProblem(text: string): string | null {
  const value = text.trim();
  if (!value) return "Enter the target share.";
  if (!/^\d+$/.test(value)) return "Enter a whole number from 0 to 100.";
  const number = Number(value);
  return number > 100 ? "Enter a whole number from 0 to 100." : null;
}

/** The track a pool row is on; rows from before V30 count as Direct assistance, as the backend backfilled them. */
export function trackOf(row: { track?: PoolTrack | null }): PoolTrack {
  return row.track ?? DEFAULT_TRACK;
}

/** PATCH path for a pool row's track: by assessment, or by whitelist entry for a fast-track row without one. */
export function trackPath(api: string, row: { source: "ASSESSMENT" | "WHITELIST"; assessmentId?: string; whitelistEntryId?: string }) {
  return row.source === "WHITELIST"
    ? `${api}/whitelist/${encodeURIComponent(row.whitelistEntryId ?? "")}/track`
    : `${api}/${encodeURIComponent(row.assessmentId ?? "")}/track`;
}

/** What a refused track change means for the admin (409s of RR 25.3), or null for the server's own message. */
export function trackChangeProblem(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null;
  switch (error.code) {
    case "VERSION_CONFLICT":
      return "Someone changed this household's pool row meanwhile. The list has been reloaded: check the track and try again.";
    case "POOL_ENTRY_DISBURSED":
      return "This household has already been paid, so its track can't change any more.";
    case "POOL_ENTRY_NOT_OPEN":
      return "This household is no longer waiting or in the pool, so its track can't change.";
    default:
      return null;
  }
}

function percent(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value * 10) / 10}%` : null;
}

/**
 * The amber notice for a TRACK_SPLIT_OFF_TARGET warning, or null when there is
 * none. The backend's message wins; the actual and target shares are added
 * when it sent them under a likely name.
 */
export function splitWarningText(warnings: ApiWarning[]): string | null {
  const warning = warnings.find((item) => item.code === SPLIT_WARNING);
  if (!warning) return null;
  if (warning.message) return warning.message;
  const details = warning.details;
  const actual = percent(details.eePercent ?? details.actualEePercent ?? details.actual);
  const target = percent(details.targetEePercent ?? details.target);
  const figures = actual && target ? ` (now ${actual}, target ${target})` : "";
  return `The Economic empowerment share is more than ${SPLIT_TOLERANCE_POINTS} points off the target${figures}. This doesn't block anything.`;
}
