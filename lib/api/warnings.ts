/**
 * Non-blocking warnings on a successful answer, e.g. TRACK_SPLIT_OFF_TARGET
 * on pooling, a track change or a payout prepare (RR 25.3). The contract says
 * the answer "may carry warnings[CODE]" without fixing the shape, so plain
 * codes and `{code, message, ...}` objects are both read, from the envelope
 * or from `data.warnings`.
 */
export type ApiWarning = {
  code: string;
  message: string | null;
  /** Any other fields the backend sent (actual and target shares, basis…). */
  details: Record<string, unknown>;
};

function readList(value: unknown): ApiWarning[] {
  if (!Array.isArray(value)) return [];
  const warnings: ApiWarning[] = [];
  for (const item of value) {
    if (typeof item === "string" && item.trim()) {
      warnings.push({ code: item.trim(), message: null, details: {} });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const { code, message, ...rest } = item as Record<string, unknown>;
    if (typeof code !== "string" || !code) continue;
    warnings.push({ code, message: typeof message === "string" && message ? message : null, details: rest });
  }
  return warnings;
}

/** The warnings of an `{success, data, warnings}` envelope, each code once. */
export function parseWarnings(envelope: unknown): ApiWarning[] {
  if (!envelope || typeof envelope !== "object") return [];
  const record = envelope as Record<string, unknown>;
  const data = record.data && typeof record.data === "object" && !Array.isArray(record.data) ? (record.data as Record<string, unknown>) : null;
  const seen = new Set<string>();
  return [...readList(record.warnings), ...readList(data?.warnings)].filter((warning) => {
    if (seen.has(warning.code)) return false;
    seen.add(warning.code);
    return true;
  });
}
