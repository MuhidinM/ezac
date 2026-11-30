/**
 * "Where your zakat went": GET /api/payments/v1/me/allocation for a Hijri
 * year. These are commission-wide figures (no household data). The shape is
 * the one the backend confirmed (answers 5.2): only paid payouts in the year
 * count, each list is largest first, and `households` counts distinct
 * households.
 */

/** One fund, region or track. */
export type AllocationEntry = {
  /** ZAKAT or WAQF; the region name ("Unknown" when not set); ECONOMIC_EMPOWERMENT or DIRECT_ASSISTANCE. */
  key: string;
  disbursedEtb: number;
  households: number;
};

export type Allocation = {
  period: { label: string; from: string; to: string };
  totalDisbursedEtb: number;
  households: number;
  byFund: AllocationEntry[];
  byRegion: AllocationEntry[];
  byTrack: AllocationEntry[];
  note: string | null;
};

export type AllocationGroup = "fund" | "region" | "track";

/** The region key the backend uses when a payout has no region. */
export const UNKNOWN_REGION = "Unknown";

function entries(list: AllocationEntry[] | null | undefined): AllocationEntry[] {
  return Array.isArray(list)
    ? list.map(({ key, disbursedEtb, households }) => ({ key, disbursedEtb, households }))
    : [];
}

/**
 * The answer with only the documented aggregates, for the donor BFF to pass
 * on: anything else the service may add later stays on the server.
 */
export function readAllocation(data: Allocation): Allocation {
  return {
    period: { label: data.period?.label, from: data.period?.from, to: data.period?.to },
    totalDisbursedEtb: data.totalDisbursedEtb,
    households: data.households,
    byFund: entries(data.byFund),
    byRegion: entries(data.byRegion),
    byTrack: entries(data.byTrack),
    note: data.note ?? null,
  };
}

export type AllocationLabels = {
  funds: Record<string, string>;
  tracks: Record<string, string>;
  unknownRegion: string;
};

/** "DIRECT_ASSISTANCE" -> "Direct assistance", for a key the dictionary doesn't know yet. */
function humanize(key: string): string {
  const words = key.replace(/_/g, " ").trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
}

/** A plain label for a fund, region or track key in the page's language. */
export function allocationLabel(group: AllocationGroup, key: string, labels: AllocationLabels): string {
  if (group === "fund") return labels.funds[key] ?? humanize(key);
  if (group === "track") return labels.tracks[key] ?? humanize(key);
  return key === UNKNOWN_REGION ? labels.unknownRegion : key;
}
