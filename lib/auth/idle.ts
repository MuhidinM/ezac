/** The staff idle sign-out when NEXT_PUBLIC_IDLE_MINUTES is not set. */
export const DEFAULT_IDLE_MINUTES = 15;

/**
 * The longest idle time allowed. The backend ends a staff session after 60
 * minutes without a token refresh (RR 25.1). The portal refreshes at most
 * every 5 minutes while the user is active, an access token can still be good
 * for up to 5 more, and the warning adds a minute: 45 keeps the portal's own
 * sign-out, with its save, ahead of the backend's.
 */
export const MAX_IDLE_MINUTES = 45;

/** Idle minutes from the env value: a whole number from 1 to MAX_IDLE_MINUTES, else the default. */
export function idleMinutes(raw: string | undefined | null): number {
  const value = Number(raw?.trim());
  if (!raw?.trim() || !Number.isFinite(value) || value < 1) return DEFAULT_IDLE_MINUTES;
  return Math.min(Math.floor(value), MAX_IDLE_MINUTES);
}

/** While the user is active, renew the server session at most this often. */
export const KEEP_ALIVE_EVERY_MS = 5 * 60 * 1000;

/** Whether activity now should renew the session (the last renewal was long enough ago). */
export function keepAliveDue(now: number, lastRenewed: number): boolean {
  return now - lastRenewed >= KEEP_ALIVE_EVERY_MS;
}

/**
 * The last activity in any tab, so work in one keeps the others signed in.
 * Only a hint for the timer on screen: the server ends an idle session by its
 * own times (lib/auth/session-clock.ts), whatever is stored here.
 */
const ACTIVITY_KEY = "ezac_last_activity";

/** 0 when unknown, or when the stored time is in the future and so not real. */
export function sharedActivity(now: number): number {
  try {
    const at = Number(window.localStorage.getItem(ACTIVITY_KEY)) || 0;
    return at > now ? 0 : at;
  } catch {
    return 0;
  }
}

export function shareActivity(at: number): void {
  try {
    window.localStorage.setItem(ACTIVITY_KEY, String(at));
  } catch {
    // Storage blocked: this tab still keeps its own timer.
  }
}

export function clearSharedActivity(): void {
  try {
    window.localStorage.removeItem(ACTIVITY_KEY);
  } catch {
    // Nothing was stored either.
  }
}
