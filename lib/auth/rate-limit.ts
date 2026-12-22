import { logEvent } from "@/lib/api/log";

/**
 * Small in-memory limiters for failed sign-in and password-change attempts.
 *
 * They live in this server process only: a restart starts the counts again,
 * and so does a deploy (nginx sends traffic to one of the two copies). An
 * attacker can't cause either, and gets one more round of guesses from it at
 * most. A cluster would need a shared store. Keycloak's own brute-force
 * detection remains the lasting control, since the gateway login is reachable
 * without this app.
 */

type FailureWindow = { failures: number; resetAt: number };

type Rule = { limit: number; windowMs: number };

/** Each time a key reaches its limit again the wait doubles, up to this. Never longer: a lock must end by itself. */
const MAX_LOCK_MS = 60 * 60 * 1000;

/** A key that stays under its limit this long starts again from the shortest wait. */
const FORGET_LOCKS_MS = 24 * 60 * 60 * 1000;

/** Hard cap on tracked keys so a flood of usernames can't grow memory without bound. */
const MAX_KEYS = 10_000;

/** What a caller is told to wait when the limit is reached only by attempts still in flight. */
const IN_FLIGHT_WAIT_MS = 1_000;

/** The IP clientIp() returns when the proxy didn't say who the browser is. */
export const UNKNOWN_IP = "unknown";

/**
 * What an address counts as: itself, or for IPv6 its /64, because one
 * customer line has a whole /64 to pick addresses from.
 */
function addressKey(ip: string): string {
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.toLowerCase().split("%")[0].split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - start.length - end.length);
  const groups = [...start, ...Array<string>(zeros).fill("0"), ...end];
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

class FailureCounter {
  private readonly windows = new Map<string, FailureWindow>();
  /** How often each key has reached its limit lately. */
  private readonly locks = new Map<string, { count: number; until: number }>();
  /** Attempts that passed the check and are still waiting on the gateway. */
  private readonly pending = new Map<string, number>();
  private readonly rule: Rule;

  constructor(rule: Rule) {
    this.rule = rule;
  }

  /**
   * Milliseconds until `key` may try again, or 0 when it is under the limit.
   * Attempts still in flight count too, so a burst of parallel requests can't
   * all slip past before the first failure is recorded.
   */
  blockedFor(key: string, now: number): number {
    let entry = this.windows.get(key);
    if (entry && entry.resetAt <= now) {
      this.windows.delete(key);
      entry = undefined;
    }
    const failures = entry?.failures ?? 0;
    if (failures + (this.pending.get(key) ?? 0) < this.rule.limit) return 0;
    return failures >= this.rule.limit && entry ? entry.resetAt - now : IN_FLIGHT_WAIT_MS;
  }

  acquire(key: string): void {
    this.pending.set(key, (this.pending.get(key) ?? 0) + 1);
  }

  release(key: string): void {
    const left = (this.pending.get(key) ?? 0) - 1;
    if (left > 0) this.pending.set(key, left);
    else this.pending.delete(key);
  }

  fail(key: string, now: number): void {
    const entry = this.windows.get(key);
    if (entry && entry.resetAt > now) {
      entry.failures += 1;
      if (entry.failures === this.rule.limit) entry.resetAt = this.lock(key, entry.resetAt, now);
      return;
    }
    if (entry) this.windows.delete(key);
    this.makeRoom(now);
    this.windows.set(key, { failures: 1, resetAt: now + this.rule.windowMs });
  }

  reset(key: string): void {
    this.windows.delete(key);
    this.locks.delete(key);
  }

  /** The limit is reached: when it ends. The first time that is the window's own end. */
  private lock(key: string, windowEnd: number, now: number): number {
    const last = this.locks.get(key);
    const count = last && last.until + FORGET_LOCKS_MS > now ? last.count + 1 : 1;
    const until = count === 1 ? windowEnd : now + Math.min(this.rule.windowMs * 2 ** (count - 1), MAX_LOCK_MS);
    this.locks.delete(key);
    if (this.locks.size >= MAX_KEYS) {
      const oldest = this.locks.keys().next().value;
      if (oldest !== undefined) this.locks.delete(oldest);
    }
    this.locks.set(key, { count, until });
    return until;
  }

  /**
   * A key is re-inserted when its window restarts, so Map order is close to
   * expiry order (a longer lock can outlast the ones behind it): the oldest
   * windows sit at the front. Drop expired ones from there, and the oldest
   * live ones if still full. Cheap even under a flood of new keys.
   */
  private makeRoom(now: number): void {
    for (const [key, entry] of this.windows) {
      if (entry.resetAt > now && this.windows.size < MAX_KEYS) break;
      this.windows.delete(key);
    }
  }
}

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** Failed sign-ins on the whole site in 15 minutes that are worth telling someone about. */
const SITE_FAILURES_ALERT = 100;

/**
 * Failures per login name from everywhere: the staff and donor pages reach
 * the same accounts, so they share it. On globalThis because the two routes
 * can be separate bundles, each with its own copy of this module.
 */
type SharedCounts = { accounts: FailureCounter; site: { failures: number; resetAt: number } };
const shared = globalThis as typeof globalThis & { __ezacSignInCounts?: SharedCounts };
function signInCounts(): SharedCounts {
  return (shared.__ezacSignInCounts ??= {
    accounts: new FailureCounter({ limit: 10, windowMs: 60 * 60 * 1000 }),
    site: { failures: 0, resetAt: 0 },
  });
}

/** Guessing spread over many addresses and names stays under every limit; the total still shows it. */
function countSiteFailure(now: number): void {
  const { site } = signInCounts();
  if (site.resetAt <= now) {
    site.failures = 0;
    site.resetAt = now + FIFTEEN_MINUTES;
  }
  site.failures += 1;
  if (site.failures === SITE_FAILURES_ALERT) {
    logEvent("warn", "login_attack_suspected", {
      failures: site.failures,
      message: "failed sign-ins on the whole site in the last 15 minutes; see login_refused for accounts and addresses",
    });
  }
}

export type AttemptOutcome = "failure" | "success" | "neutral";

export type Attempt = {
  /** Seconds to wait before trying again; 0 when the attempt may go ahead. */
  retryAfter: number;
  /**
   * Call exactly once when the attempt is over (use try/finally): "failure"
   * for a wrong password, "success" when it worked, "neutral" for anything
   * else (timeouts, outages). Does nothing when retryAfter > 0.
   */
  finish(outcome: AttemptOutcome): void;
};

export type AttemptLimiter = {
  /**
   * Checks every limit and, when the attempt may go ahead, reserves a place
   * for it straight away (no await between the check and the reservation).
   * `device` is the id of a browser that signed in to this account before
   * (lib/auth/device.ts), or null.
   */
  begin(ip: string, account: string, device?: string | null): Attempt;
};

/**
 * Counts failures per account+IP and per IP, and for sign-in per account from
 * everywhere. A success clears the account's counts only, so one working
 * login can't be used to reset the IP budget.
 *
 * A known browser is counted by itself instead: the account limit could
 * otherwise be used to keep its owner out, and the IP limit to keep out a
 * whole office.
 *
 * When the IP is unknown (the reverse proxy sent no X-Real-IP or
 * X-Forwarded-For, so every visitor looks the same), the per-IP limit is
 * skipped: it would be one bucket for the whole site, and 30 wrong passwords
 * from anyone would lock every staff member out. The per-account limits still
 * apply, which is what Keycloak's own lockout does.
 */
function createAttemptLimiter(perAccount: Rule, perIp: Rule, options: { signIn?: boolean } = {}): AttemptLimiter {
  const accounts = new FailureCounter(perAccount);
  const ips = new FailureCounter(perIp);
  const devices = new FailureCounter(perAccount);

  type Count = { counter: FailureCounter; key: string; clearedBySuccess: boolean };
  function countsFor(ip: string, account: string, device: string | null): Count[] {
    if (device) return [{ counter: devices, key: `${device}|${account}`, clearedBySuccess: true }];
    const address = addressKey(ip);
    const counts: Count[] = [{ counter: accounts, key: `${address}|${account}`, clearedBySuccess: true }];
    if (ip !== UNKNOWN_IP) counts.push({ counter: ips, key: address, clearedBySuccess: false });
    if (options.signIn) counts.push({ counter: signInCounts().accounts, key: account, clearedBySuccess: true });
    return counts;
  }

  return {
    begin(ip, account, device = null) {
      const now = Date.now();
      const counts = countsFor(ip, account, device);
      const wait = Math.max(...counts.map(({ counter, key }) => counter.blockedFor(key, now)));
      if (wait > 0) {
        return { retryAfter: Math.ceil(wait / 1000), finish: () => undefined };
      }

      for (const { counter, key } of counts) counter.acquire(key);
      let finished = false;
      return {
        retryAfter: 0,
        finish(outcome) {
          if (finished) return;
          finished = true;
          const at = Date.now();
          for (const { counter, key, clearedBySuccess } of counts) {
            counter.release(key);
            if (outcome === "failure") counter.fail(key, at);
            else if (outcome === "success" && clearedBySuccess) counter.reset(key);
          }
          if (outcome === "failure" && options.signIn) countSiteFailure(at);
        },
      };
    },
  };
}

/** Sign-in: 5 failures per username and IP and 30 per IP in 15 minutes, and 10 per username from anywhere in an hour. */
export const loginLimiter = createAttemptLimiter(
  { limit: 5, windowMs: FIFTEEN_MINUTES },
  { limit: 30, windowMs: FIFTEEN_MINUTES },
  { signIn: true },
);

/** Password change: 5 wrong current passwords per account and IP, 30 per IP, in 15 minutes. */
export const passwordChangeLimiter = createAttemptLimiter(
  { limit: 5, windowMs: FIFTEEN_MINUTES },
  { limit: 30, windowMs: FIFTEEN_MINUTES },
);

/**
 * Donor sign-in on the public site: the same numbers as staff sign-in, in
 * its own counters per IP so donors guessing can't lock staff out of a shared
 * office IP. The count per account is shared with staff sign-in.
 */
export const donorLoginLimiter = createAttemptLimiter(
  { limit: 5, windowMs: FIFTEEN_MINUTES },
  { limit: 30, windowMs: FIFTEEN_MINUTES },
  { signIn: true },
);

/**
 * Wrong SMS codes on donor sign-up and password reset, per IP and sign-up
 * (or reset) id. The auth service locks a code after 5 wrong entries; this
 * stops one visitor spraying many sign-ups from here.
 */
export const donorCodeLimiter = createAttemptLimiter(
  { limit: 10, windowMs: FIFTEEN_MINUTES },
  { limit: 30, windowMs: FIFTEEN_MINUTES },
);

/** Wrong passwords when a donor deletes the account. */
export const donorPasswordLimiter = createAttemptLimiter(
  { limit: 5, windowMs: FIFTEEN_MINUTES },
  { limit: 30, windowMs: FIFTEEN_MINUTES },
);

/** "Too many sign-in attempts. Wait 12 minutes and try again." */
export function tooManyAttemptsMessage(retryAfterSeconds: number, what = "sign-in attempts"): string {
  if (retryAfterSeconds <= 5) return `Another attempt is still being checked. Wait a moment and try again.`;
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many ${what}. Wait ${minutes} minute${minutes === 1 ? "" : "s"} and try again.`;
}

export type RequestLimiter = {
  /**
   * True when one more request from `key` (an IP) fits in this minute's budget, and
   * counts it. `key` null (unknown IP) is only counted against the total.
   */
  allow(key: string | null, now?: number): boolean;
};

/**
 * Fixed one-minute windows: at most `perKey` requests per key and `total`
 * for everyone together, so one browser (or a flood of made-up IPs) can't
 * fill the log. For cookieless report endpoints, not sign-in.
 */
export function createRequestLimiter({ perKey, total, windowMs = 60_000 }: { perKey: number; total: number; windowMs?: number }): RequestLimiter {
  let windowStart = 0;
  let totalCount = 0;
  const counts = new Map<string, number>();

  return {
    allow(key, now = Date.now()) {
      if (now - windowStart >= windowMs) {
        windowStart = now;
        totalCount = 0;
        counts.clear();
      }
      if (totalCount >= total) return false;
      if (key !== null) {
        const address = addressKey(key);
        const used = counts.get(address) ?? 0;
        if (used >= perKey) return false;
        // Bounded by `total`: a key is only added when the total has room.
        counts.set(address, used + 1);
      }
      totalCount += 1;
      return true;
    },
  };
}

/**
 * Requests that send an SMS (donor sign-up start and resend, password reset
 * start and resend): 6 per IP in 15 minutes, 300 for the whole site. Every
 * SMS costs money, and the auth service only limits per phone number.
 */
export const donorSmsLimiter = createRequestLimiter({ perKey: 6, total: 300, windowMs: FIFTEEN_MINUTES });
