import "server-only";

import { upstreamFetch } from "@/lib/api/upstream";
import { isSignedValue, signValue } from "@/lib/auth/auth-secret";
import { KEEP_ALIVE_EVERY_MS, idleMinutes } from "@/lib/auth/idle";
import { decodeJwtPayload } from "@/lib/auth/jwt";

/**
 * When a session began and when it was last used, checked by the server on
 * every request. The timer in the browser (components/auth/idle-sign-out.tsx)
 * only warns and signs out early; this is what ends the session when that
 * timer is blocked or changed, or the browser was closed.
 *
 * The two times are in an HttpOnly cookie signed by the server, tied to one
 * session. A changed, missing or foreign one counts as an ended session. No
 * server state, so it works across the blue and green copies.
 */
export type SessionKind = "staff" | "donor";
export type SessionClock = { startedAt: number; seenAt: number };
export type SessionTokens = { access?: string | null; refresh?: string | null };

export const SESSION_CLOCK_COOKIE: Record<SessionKind, string> = {
  staff: "ezac_session",
  donor: "ezac_donor_session",
};

const MINUTE = 60;
/** The backend's own longest session (10 hours) for staff and donors alike. */
const MAX_SESSION_SECONDS = 10 * 60 * MINUTE;
const DONOR_IDLE_SECONDS = 60 * MINUTE;
/** The browser's one-minute warning, and a minute to spare. */
const STAFF_GRACE_SECONDS = 2 * MINUTE;

/**
 * A working page tells the server so only every KEEP_ALIVE_EVERY_MS, so the
 * server waits that much longer than the browser. Otherwise it could end the
 * session of someone who is still typing.
 */
function idleLimit(kind: SessionKind): number {
  if (kind === "donor") return DONOR_IDLE_SECONDS;
  return idleMinutes(process.env.NEXT_PUBLIC_IDLE_MINUTES) * MINUTE + KEEP_ALIVE_EVERY_MS / 1000 + STAFF_GRACE_SECONDS;
}

const nowSeconds = () => Math.floor(Date.now() / 1000);

/** Keycloak's session id; it stays the same when the tokens are renewed. */
function sessionId({ refresh, access }: SessionTokens): string {
  const payload = decodeJwtPayload(refresh || access || "") as Record<string, unknown> | null;
  const id = payload?.sid ?? payload?.session_state ?? payload?.sub;
  return typeof id === "string" ? id : "";
}

const signedText = (kind: SessionKind, times: string, tokens: SessionTokens) =>
  `session|${kind}|${times}|${sessionId(tokens)}`;

export function newClock(): SessionClock {
  const now = nowSeconds();
  return { startedAt: now, seenAt: now };
}

export function clockValue(kind: SessionKind, clock: SessionClock, tokens: SessionTokens): string {
  const times = `${clock.startedAt}.${clock.seenAt}`;
  return `${times}.${signValue(signedText(kind, times, tokens))}`;
}

/** The session's times, or null when it is over: idle or open too long, or no valid times. */
export function readClock(kind: SessionKind, value: string | undefined, tokens: SessionTokens): SessionClock | null {
  const [, times, signature] = /^(\d{10}\.\d{10})\.([A-Za-z0-9_-]{43})$/.exec(value ?? "") ?? [];
  if (!times || !signature || !isSignedValue(signedText(kind, times, tokens), signature)) return null;
  const [startedAt, seenAt] = times.split(".").map(Number);
  const now = nowSeconds();
  if (now - seenAt > idleLimit(kind) || now - startedAt > MAX_SESSION_SECONDS) return null;
  return { startedAt, seenAt };
}

/** The same session, used now. */
export function touchedClock(clock: SessionClock): SessionClock {
  return { startedAt: clock.startedAt, seenAt: nowSeconds() };
}

/** Writing the cookie on every request would be waste. */
export function touchDue(clock: SessionClock): boolean {
  return nowSeconds() - clock.seenAt >= 30;
}

export function clockMaxAge(kind: SessionKind): number {
  return idleLimit(kind);
}

/** Parallel requests find the same session over: end it upstream once. */
const ending = new Set<string>();

/**
 * End an expired session at the auth service as well, so a copy of its
 * refresh token is no use. Nobody waits for it: the cookies go either way.
 */
export function endUpstream(refreshToken: string | null | undefined): void {
  if (!refreshToken || ending.has(refreshToken)) return;
  ending.add(refreshToken);
  setTimeout(() => ending.delete(refreshToken), 60_000).unref?.();
  void upstreamFetch(
    "/api/auth/v1/logout",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refreshToken }) },
    { label: "auth/expired session", timeoutMs: 10_000 },
  )
    .then((call) => call.response.body?.cancel().finally(() => call.settle()))
    // upstreamFetch logged it; Keycloak's own idle limit ends the session later.
    .catch(() => undefined);
}
