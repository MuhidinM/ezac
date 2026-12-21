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

/**
 * A row of GET /admin/disbursements/track-split (backend answer 7.6): paid
 * payouts per track. `groupBy=month` fills `period` (YYYY-MM, Addis Ababa
 * time), `groupBy=branch` fills `branchName`; `total` has both empty. The
 * percentages are null when there is nothing to divide.
 */
export type TrackSplitRow = {
  period?: string | null;
  branchName?: string | null;
  ee: TrackTotals;
  direct: TrackTotals;
  eePercentByAmount: number | null;
  eePercentByCount: number | null;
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

/** A row's EE share by amount and by count, as the backend sent them (null when there is nothing to divide). */
export function rowShares(row: Pick<TrackSplitRow, "eePercentByAmount" | "eePercentByCount"> | null | undefined) {
  const given = (value: number | null | undefined) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  return { byAmount: given(row?.eePercentByAmount), byCount: given(row?.eePercentByCount) };
}

export type SplitStatus = "on-target" | "under" | "over";

/** Where an EE share stands against the target, with the backend's 5-point tolerance. */
export function splitStatus(actual: number | null, target: number, tolerance = SPLIT_TOLERANCE_POINTS): SplitStatus | null {
  if (actual === null) return null;
  if (actual < target - tolerance) return "under";
  if (actual > target + tolerance) return "over";
  return "on-target";
}

/** "Nov 2026" for a YYYY-MM period, or the text as it is. */
export function monthLabel(period: string | null | undefined): string {
  const raw = period ?? "";
  const match = /^(\d{4})-(\d{2})/.exec(raw);
  if (!match) return raw || "—";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

/** "Nov 2026" for a month row, the branch for a branch row. */
export function splitRowLabel(row: TrackSplitRow, groupBy: TrackSplit["groupBy"]): string {
  if (groupBy === "branch") return row.branchName || "No branch";
  return monthLabel(row.period);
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
    case "TRACK_NOT_ALLOWED":
      return "This is an institution: institutions are paid through Direct assistance only, so the track can't change.";
    default:
      return null;
  }
}

function percent(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? `${Math.round(value * 10) / 10}%` : null;
}

function wholeCount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * The amber notice for a TRACK_SPLIT_OFF_TARGET warning, or null when there is
 * none: "EE share 22.5% against the 30% target", with the basis (answer 7.5):
 * the pooled households (COUNT, on pooling and track changes) or the amount
 * paid in a month (AMOUNT, on preparing a payout). Without the shares, the
 * backend's message.
 */
export function splitWarningText(warnings: ApiWarning[]): string | null {
  const warning = warnings.find((item) => item.code === SPLIT_WARNING);
  if (!warning) return null;
  const params = warning.params;
  const actual = percent(params.actualEePercent);
  const target = percent(params.targetEePercent);
  const end = " This doesn't block anything.";
  if (!actual || !target) {
    return warning.message ?? `The Economic empowerment share is more than ${SPLIT_TOLERANCE_POINTS} points off the target.${end}`;
  }
  let basis = "";
  if (params.basis === "COUNT") {
    const rows = wholeCount(params.pooledRows);
    basis = rows !== null ? `, by number of households (${rows} pooled)` : ", by number of households";
  } else if (params.basis === "AMOUNT") {
    const period = typeof params.period === "string" && params.period ? ` in ${monthLabel(params.period)}` : "";
    basis = `, by amount paid${period}`;
  }
  return `EE share ${actual} against the ${target} target${basis}.${end}`;
}
