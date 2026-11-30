/**
 * Non-blocking warnings on a successful answer, e.g. TRACK_SPLIT_OFF_TARGET
 * on pooling, a track change or a payout prepare (RR 25.3). They are
 * `{code, message, params}` objects on the envelope, next to `data`, and left
 * out when there are none (backend answer 7.5).
 */
export type ApiWarning = {
  code: string;
  message: string | null;
  params: Record<string, unknown>;
};

function warningOf(item: unknown): ApiWarning | null {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const { code, message, params } = item as Record<string, unknown>;
  if (typeof code !== "string" || !code.trim()) return null;
  return {
    code: code.trim(),
    message: typeof message === "string" && message.trim() ? message : null,
    params: params && typeof params === "object" && !Array.isArray(params) ? (params as Record<string, unknown>) : {},
  };
}

/** The warnings of an `{success, data, warnings}` envelope, each code once. */
export function parseWarnings(envelope: unknown): ApiWarning[] {
  if (!envelope || typeof envelope !== "object") return [];
  const list = (envelope as Record<string, unknown>).warnings;
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const warnings: ApiWarning[] = [];
  for (const item of list) {
    const warning = warningOf(item);
    if (!warning || seen.has(warning.code)) continue;
    seen.add(warning.code);
    warnings.push(warning);
  }
  return warnings;
}
