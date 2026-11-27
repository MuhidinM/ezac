/**
 * "Where your zakat went": GET /api/payments/v1/me/allocation answers
 * `{period, totalDisbursedEtb, households, byFund[], byRegion[], byTrack[], note}`
 * for a Hijri year. These are commission-wide figures (no household data).
 * The contract does not name the fields of the list items yet, so each row
 * is read leniently: a label from the first text field we know, an amount
 * from the first number field we know. Rows without either are dropped.
 */

export type AllocationRow = { key: string; label: string; amountEtb: number };

export type Allocation = {
  periodLabel: string | null;
  totalDisbursedEtb: number | null;
  households: number | null;
  byFund: AllocationRow[];
  byRegion: AllocationRow[];
  byTrack: AllocationRow[];
  note: string | null;
};

const LABEL_FIELDS = ["label", "name", "title", "fund", "fundName", "region", "regionName", "track", "key", "code"];
const AMOUNT_FIELDS = ["amountEtb", "totalEtb", "disbursedEtb", "totalDisbursedEtb", "amount", "total"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function rows(value: unknown): AllocationRow[] {
  if (!Array.isArray(value)) return [];
  const result: AllocationRow[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const label = LABEL_FIELDS.map((field) => text(item[field])).find((found) => found !== null) ?? null;
    const amount = AMOUNT_FIELDS.map((field) => number(item[field])).find((found) => found !== null) ?? null;
    if (label === null || amount === null || amount < 0) continue;
    result.push({ key: `${label}-${result.length}`, label, amountEtb: amount });
  }
  return result.sort((a, b) => b.amountEtb - a.amountEtb);
}

function periodLabel(value: unknown): string | null {
  if (isRecord(value)) return text(value.label) ?? text(value.year);
  return text(value) ?? (number(value) !== null ? String(value) : null);
}

export function readAllocation(data: unknown): Allocation | null {
  if (!isRecord(data)) return null;
  return {
    periodLabel: periodLabel(data.period),
    totalDisbursedEtb: number(data.totalDisbursedEtb),
    households: number(data.households),
    byFund: rows(data.byFund),
    byRegion: rows(data.byRegion),
    byTrack: rows(data.byTrack),
    note: text(data.note),
  };
}
