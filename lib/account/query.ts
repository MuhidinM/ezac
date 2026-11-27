/**
 * Checks shared by the donor pages and the donor BFF (app/bff/donor/*):
 * what goes into a gateway path or query is checked here first, so the BFF
 * forwards only known parameters with harmless values.
 */

/** Ids the auth and payment services hand out: ds_…, pr_…, zp_…, ZC-2026-000123, card references. */
const PUBLIC_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;

export function isPublicId(value: unknown): value is string {
  return typeof value === "string" && PUBLIC_ID.test(value);
}

/** A cause id as zakat-engine issues them (UUIDs, slugs, "general"). */
const CAUSE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** YYYY-MM-DD that is a real calendar date. */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const HISTORY_TYPES = ["zakat", "sadaqah", "card"] as const;
export type HistoryType = (typeof HISTORY_TYPES)[number];

export type HistoryFilters = {
  page?: number;
  limit?: number;
  type?: HistoryType | "";
  /** Inclusive dates, YYYY-MM-DD. */
  from?: string;
  to?: string;
  causeId?: string;
};

export type QueryResult = { ok: true; query: string } | { ok: false; problem: "dates" | "range" | "invalid" };

/**
 * The query string for GET /me/payments, or what is wrong with the filters.
 * Empty filters are left out. "range" means `from` is after `to`.
 */
export function historyQuery(filters: HistoryFilters): QueryResult {
  const params = new URLSearchParams();
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  if (!Number.isInteger(page) || page < 1 || page > 10_000) return { ok: false, problem: "invalid" };
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return { ok: false, problem: "invalid" };
  params.set("page", String(page));
  params.set("limit", String(limit));

  if (filters.type) {
    if (!(HISTORY_TYPES as readonly string[]).includes(filters.type)) return { ok: false, problem: "invalid" };
    params.set("type", filters.type);
  }
  const from = filters.from?.trim() ?? "";
  const to = filters.to?.trim() ?? "";
  if ((from && !isIsoDate(from)) || (to && !isIsoDate(to))) return { ok: false, problem: "dates" };
  if (from && to && from > to) return { ok: false, problem: "range" };
  if (from) params.set("from", from);
  if (to) params.set("to", to);

  const causeId = filters.causeId?.trim() ?? "";
  if (causeId) {
    if (!CAUSE_ID.test(causeId)) return { ok: false, problem: "invalid" };
    params.set("causeId", causeId);
  }
  return { ok: true, query: params.toString() };
}

/** The filters from a request's query string (the BFF re-checks what the page sent). */
export function filtersFromSearch(search: URLSearchParams): HistoryFilters {
  const number = (name: string) => {
    const raw = search.get(name);
    return raw === null || raw === "" ? undefined : Number(raw);
  };
  return {
    page: number("page"),
    limit: number("limit"),
    type: (search.get("type") ?? "") as HistoryType | "",
    from: search.get("from") ?? undefined,
    to: search.get("to") ?? undefined,
    causeId: search.get("causeId") ?? undefined,
  };
}

/** Hijri years the statement and allocation endpoints accept here. */
const MIN_HIJRI_YEAR = 1400;
const MAX_HIJRI_YEAR = 1600;

/** A Hijri year from a query value, or null when absent or out of range. */
export function hijriYear(value: string | null | undefined): number | null {
  if (!value || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= MIN_HIJRI_YEAR && year <= MAX_HIJRI_YEAR ? year : null;
}

/** "1448 AH" -> 1448; null when the label has no year. */
export function hijriYearFromLabel(label: string | null | undefined): number | null {
  const match = label ? /(\d{4})/.exec(label) : null;
  return match ? hijriYear(match[1]) : null;
}

/**
 * Today's Hijri year (Umm al-Qura calendar, Addis Ababa day), for when the
 * giving summary hasn't said which year is current. The backend's own period
 * wins when it is known.
 */
export function currentHijriYear(now: Date = new Date()): number | null {
  try {
    const part = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
      year: "numeric",
      timeZone: "Africa/Addis_Ababa",
    })
      .formatToParts(now)
      .find((item) => item.type === "year");
    return hijriYear(part?.value.replace(/\D/g, ""));
  } catch {
    return null;
  }
}

/** The current Hijri year and the `count - 1` before it, newest first (for the statement picker). */
export function hijriYearOptions(current: number | null, count = 5): number[] {
  if (current === null) return [];
  const years: number[] = [];
  for (let year = current; year > current - count && year >= MIN_HIJRI_YEAR; year -= 1) years.push(year);
  return years;
}
