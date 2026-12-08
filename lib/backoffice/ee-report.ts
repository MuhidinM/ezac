/**
 * GET /analytics/economic-empowerment (beneficiary-service): the Economic
 * empowerment report on the Overview. A snapshot of today, with no date range.
 * Pure helpers, so they are unit-tested.
 */

export type EeKeyCount = { key: string; count: number };

export type EeBranchRow = {
  /** A string; null when the backend sends a row for households with no branch. */
  branchId: string | null;
  branchName: string | null;
  economicEmpowerment: number;
  directAssistance: number;
};

export type EeReport = {
  /** Pooled or paid households by Assistance category (pool track). */
  households: {
    categorised: number;
    economicEmpowerment: number;
    directAssistance: number;
    /** One decimal. The backend sends 0.0 when nothing is categorised; see eeShare. */
    eePercent: number | null;
    byBranch: EeBranchRow[];
  };
  /** Each household's current assessment once, when SUBMITTED, APPROVED, REJECTED or DEFERRED. */
  readiness: {
    assessed: number;
    interested: number;
    notInterested: number;
    notAnswered: number;
    ready: number;
    needsTraining: number;
    notSuitable: number;
  };
  /** The interested households of `readiness`. */
  activities: {
    byActivityType: EeKeyCount[];
    byPreferredMode: EeKeyCount[];
    /** A household that chose several kinds of support counts once under each. */
    bySupportNeeded: EeKeyCount[];
    capitalRequested: { households: number; totalEtb: number; averageEtb: number };
  };
};

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

/** The EE share of categorised households, or null when none is categorised (the backend sends 0.0 then). */
export function eeShare(households: Pick<EeReport["households"], "categorised" | "eePercent"> | null | undefined): number | null {
  if (!households || count(households.categorised) === 0) return null;
  const percent = households.eePercent;
  return typeof percent === "number" && Number.isFinite(percent) ? percent : null;
}

/** "28.3%" or "—". */
export function formatShare(percent: number | null): string {
  return percent === null ? "—" : `${percent.toFixed(1)}%`;
}

/**
 * Interested households by readiness. `notRated` is what the three ratings
 * leave of `interested` (households assessed before the readiness rules); it
 * is 0 when they add up.
 */
export function readinessParts(readiness: EeReport["readiness"] | null | undefined) {
  const ready = count(readiness?.ready);
  const needsTraining = count(readiness?.needsTraining);
  const notSuitable = count(readiness?.notSuitable);
  const notRated = Math.max(0, count(readiness?.interested) - ready - needsTraining - notSuitable);
  return { ready, needsTraining, notSuitable, notRated };
}

/**
 * The branch rows with their total, largest first. A row with no branch is
 * named "No branch"; rows with nothing in them are dropped.
 */
export function branchRows(rows: EeBranchRow[] | null | undefined) {
  return (rows ?? [])
    .map((row) => {
      const ee = count(row.economicEmpowerment);
      const direct = count(row.directAssistance);
      return {
        key: row.branchId ?? "none",
        name: row.branchName?.trim() || (row.branchId ? `Branch ${row.branchId}` : "No branch"),
        ee,
        direct,
        total: ee + direct,
      };
    })
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}

/** What `byBranch` misses of `categorised` (households with no branch, if the backend leaves them out). */
export function unbranched(households: Pick<EeReport["households"], "categorised" | "byBranch"> | null | undefined): number {
  if (!households) return 0;
  const listed = branchRows(households.byBranch).reduce((sum, row) => sum + row.total, 0);
  return Math.max(0, count(households.categorised) - listed);
}
