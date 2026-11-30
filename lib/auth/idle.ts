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
