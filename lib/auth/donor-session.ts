import "server-only";

import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";

import { bffError, bffJson, safeFileResponse } from "@/lib/api/bff";
import { ApiError } from "@/lib/api/errors";
import { gatewayRequest } from "@/lib/api/gateway";
import { errorFields, logEvent } from "@/lib/api/log";
import type { MeProfile } from "@/lib/api/types";
import {
  UPSTREAM_FILE_TIMEOUT_MS,
  UPSTREAM_MESSAGES,
  newRequestId,
  readUpstreamJson,
  upstreamError,
  upstreamFetch,
} from "@/lib/api/upstream";
import {
  APP_ROLES,
  DONOR_ACCESS_TOKEN_COOKIE,
  DONOR_COOKIE_PATH,
  DONOR_REFRESH_TOKEN_COOKIE,
  HOUSEHOLD_ROLE,
  isDonorOnly,
} from "@/lib/auth/constants";
import { decodeJwtPayload, getRoleNamesFromPayload, isTokenExpired } from "@/lib/auth/jwt";
import {
  AUTH_REQUEST_TIMEOUT_MS,
  AuthUnavailableError,
  type AuthTokens,
  expiresSoon,
  redeemRefreshToken,
  secureCookies,
  stillValid,
} from "@/lib/auth/session";
import {
  SESSION_CLOCK_COOKIE,
  type SessionClock,
  clockMaxAge,
  clockValue,
  endUpstream,
  newClock,
  readClock,
  touchDue,
  touchedClock,
} from "@/lib/auth/session-clock";

/**
 * The donor session on the public site. It is kept apart from the staff
 * session on purpose:
 *
 * - Its own cookies (ezac_donor_access, ezac_donor_refresh), HttpOnly,
 *   SameSite=Lax, Secure in production, with Path=/bff/donor. The browser
 *   sends them to the donor BFF only: /dashboard, /login and every staff
 *   BFF route never receive a donor token, so a donor can't reach them even
 *   by accident.
 * - The donor BFF reads only these cookies, never the staff ones, and lets a
 *   token through only when it is a donor account (DONOR and no staff or
 *   household role), the same rule payment-service applies.
 * - The staff BFF refuses donor and household tokens (lib/api/bff.ts), and
 *   staff sign-in refuses donor-only accounts, as a second line.
 */

const DONOR_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: DONOR_COOKIE_PATH,
};

/** A donor stays signed in at most this long without signing in again. */
const MAX_DONOR_REFRESH_SECONDS = 60 * 60 * 24 * 7;

export const DONOR_SESSION_ENDED = "Your session has ended. Sign in again.";
export const NOT_A_DONOR_ACCOUNT = "This account can't use donor pages.";

async function cookieSecure(): Promise<boolean> {
  try {
    return secureCookies((await headers()).get("x-forwarded-proto"));
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

export async function setDonorCookies(
  tokens: AuthTokens,
  options?: { secure?: boolean; clock?: SessionClock },
): Promise<void> {
  const cookieStore = await cookies();
  const secure = options?.secure ?? (await cookieSecure());
  const lifetime = tokens.refreshExpiresIn;
  const refreshMaxAge =
    lifetime && Number.isFinite(lifetime) && lifetime > 0
      ? Math.min(Math.floor(lifetime), MAX_DONOR_REFRESH_SECONDS)
      : MAX_DONOR_REFRESH_SECONDS;
  cookieStore.set(DONOR_ACCESS_TOKEN_COOKIE, tokens.accessToken, {
    ...DONOR_COOKIE_OPTIONS,
    secure,
    maxAge: tokens.expiresIn,
  });
  cookieStore.set(DONOR_REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
    ...DONOR_COOKIE_OPTIONS,
    secure,
    maxAge: refreshMaxAge,
  });
  const clock = clockValue("donor", options?.clock ?? newClock(), {
    access: tokens.accessToken,
    refresh: tokens.refreshToken,
  });
  cookieStore.set(SESSION_CLOCK_COOKIE.donor, clock, { ...DONOR_COOKIE_OPTIONS, secure, maxAge: clockMaxAge("donor") });
}

export async function clearDonorCookies(): Promise<void> {
  try {
    const cookieStore = await cookies();
    cookieStore.delete({ name: DONOR_ACCESS_TOKEN_COOKIE, path: DONOR_COOKIE_PATH });
    cookieStore.delete({ name: DONOR_REFRESH_TOKEN_COOKIE, path: DONOR_COOKIE_PATH });
    cookieStore.delete({ name: SESSION_CLOCK_COOKIE.donor, path: DONOR_COOKIE_PATH });
  } catch {
    // Read-only cookie context.
  }
}

export async function donorRefreshToken(): Promise<string | null> {
  return (await cookies()).get(DONOR_REFRESH_TOKEN_COOKIE)?.value ?? null;
}

/**
 * The donor's access token, refreshed through the auth service when it is
 * missing or about to expire (the same single-flight refresh as staff).
 * Null when there is no donor session, or it was unused for an hour or open
 * for 10 (lib/auth/session-clock.ts); AuthUnavailableError when the token
 * has expired and the auth service can't be reached.
 */
export async function getDonorAccessToken(): Promise<string | null> {
  const cookieStore = await cookies();
  const access = cookieStore.get(DONOR_ACCESS_TOKEN_COOKIE)?.value ?? null;
  const refreshToken = cookieStore.get(DONOR_REFRESH_TOKEN_COOKIE)?.value;
  if (!access && !refreshToken) return null;

  const held = { access, refresh: refreshToken };
  const clock = readClock("donor", cookieStore.get(SESSION_CLOCK_COOKIE.donor)?.value, held);
  if (!clock) {
    endUpstream(refreshToken);
    await clearDonorCookies();
    return null;
  }
  const touch = async () => {
    if (!touchDue(clock)) return;
    try {
      cookieStore.set(SESSION_CLOCK_COOKIE.donor, clockValue("donor", touchedClock(clock), held), {
        ...DONOR_COOKIE_OPTIONS,
        secure: await cookieSecure(),
        maxAge: clockMaxAge("donor"),
      });
    } catch {
      // Read-only cookie context.
    }
  };
  if (access && !expiresSoon(access)) {
    await touch();
    return access;
  }

  const usable = stillValid(access) ? access : null;
  if (!refreshToken) return usable;

  const result = await redeemRefreshToken(refreshToken);
  if (result.kind === "rejected") {
    await clearDonorCookies();
    return null;
  }
  if (result.kind === "unavailable") {
    if (!usable) throw new AuthUnavailableError();
    await touch();
    return usable;
  }
  try {
    await setDonorCookies(
      { ...result.tokens, refreshToken: result.tokens.refreshToken ?? refreshToken },
      { clock: touchedClock(clock) },
    );
  } catch {
    // Read-only cookie context; still use the new token for this request.
  }
  return result.tokens.accessToken;
}

export type DonorCheck =
  | { kind: "donor" }
  /** Signed in, but a staff or household account, or no DONOR role at all. */
  | { kind: "not-donor" }
  /** /me said 401: the token is no longer accepted. */
  | { kind: "ended" }
  | { kind: "unavailable" };

const DONOR_CHECK_TTL_MS = 5 * 60_000;
const DONOR_CHECK_MAX_ENTRIES = 1_000;
const donorChecks = new Map<string, { donor: boolean; until: number }>();

function remember(accessToken: string, donor: boolean) {
  const now = Date.now();
  if (donorChecks.size >= DONOR_CHECK_MAX_ENTRIES) {
    for (const [token, entry] of donorChecks) if (entry.until <= now) donorChecks.delete(token);
    if (donorChecks.size >= DONOR_CHECK_MAX_ENTRIES) donorChecks.clear();
  }
  donorChecks.set(accessToken, { donor, until: now + DONOR_CHECK_TTL_MS });
}

/**
 * Whether a token belongs to a donor account. The token's own roles decide
 * when they are clear: DONOR alone passes, any staff or household role
 * fails at once. A token without DONOR is checked against /me (Keycloak may
 * keep roles there), and the answer is cached per token.
 */
export async function checkDonorToken(accessToken: string): Promise<DonorCheck> {
  const payload = decodeJwtPayload(accessToken);
  if (!payload || isTokenExpired(payload)) return { kind: "ended" };
  const tokenRoles = getRoleNamesFromPayload(payload);
  const upper = new Set(tokenRoles.map((role) => role.trim().toUpperCase()));
  if (upper.has(HOUSEHOLD_ROLE) || APP_ROLES.some((role) => upper.has(role))) return { kind: "not-donor" };
  if (isDonorOnly(tokenRoles)) return { kind: "donor" };

  const cached = donorChecks.get(accessToken);
  if (cached && cached.until > Date.now()) return cached.donor ? { kind: "donor" } : { kind: "not-donor" };

  try {
    const profile = await gatewayRequest<MeProfile>("/api/auth/v1/me", {
      accessToken,
      label: "donor role check",
      timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
    });
    const meRoles = Array.isArray(profile?.roles) ? profile.roles.filter((role) => typeof role === "string") : [];
    const donor = isDonorOnly([...tokenRoles, ...meRoles]);
    remember(accessToken, donor);
    return donor ? { kind: "donor" } : { kind: "not-donor" };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 401) return { kind: "ended" };
      if (error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429) {
        return { kind: "not-donor" };
      }
    }
    return { kind: "unavailable" };
  }
}

/**
 * End a session at the auth service (revokes the refresh token). Best effort:
 * the cookies are cleared by the caller whatever happens.
 */
export async function revokeSession(refreshToken: string, label = "donor/logout"): Promise<void> {
  try {
    await gatewayRequest<unknown>("/api/auth/v1/logout", {
      method: "POST",
      body: JSON.stringify({ refreshToken }),
      label,
      timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
    });
  } catch (error) {
    logEvent("warn", "donor_logout_upstream_failed", {
      message: "the sign-in service did not end the session; cookies cleared anyway",
      ...errorFields(error),
    });
  }
}

function sessionEnded(): NextResponse {
  return bffJson({ success: false, message: DONOR_SESSION_ENDED, code: "SESSION_ENDED" }, { status: 401 });
}

function unavailable(): NextResponse {
  return bffJson({ success: false, message: new AuthUnavailableError().message }, { status: 503 });
}

type DonorAuthorization = { ok: true; accessToken: string } | { ok: false; response: NextResponse };

/** The donor's token, or the response to send: 401 not signed in, 403 not a donor account, 503 auth down. */
export async function authorizeDonor(): Promise<DonorAuthorization> {
  let accessToken: string | null;
  try {
    accessToken = await getDonorAccessToken();
  } catch (error) {
    if (error instanceof AuthUnavailableError) return { ok: false, response: unavailable() };
    throw error;
  }
  if (!accessToken) {
    await clearDonorCookies();
    return { ok: false, response: sessionEnded() };
  }

  const check = await checkDonorToken(accessToken);
  if (check.kind === "donor") return { ok: true, accessToken };
  if (check.kind === "unavailable") return { ok: false, response: unavailable() };
  // A token that isn't a donor's has no business in the donor cookies: drop it.
  await clearDonorCookies();
  if (check.kind === "ended") return { ok: false, response: sessionEnded() };
  return {
    ok: false,
    response: bffJson({ success: false, message: NOT_A_DONOR_ACCOUNT, code: "ROLE_NOT_ALLOWED" }, { status: 403 }),
  };
}

async function failureResponse(error: unknown, label: string): Promise<NextResponse> {
  if (error instanceof AuthUnavailableError) return unavailable();
  if (error instanceof ApiError) {
    if (error.status === 401) await clearDonorCookies();
    return bffError(error);
  }
  const requestId = newRequestId();
  logEvent("error", "bff_unexpected_error", { label, requestId, ...errorFields(error, { stack: true }) });
  return bffJson({ success: false, message: UPSTREAM_MESSAGES.serverError, requestId }, { status: 500 });
}

/**
 * Run `handler` with the donor's access token and answer `{ success: true, data }`.
 * Read request bodies inside the handler, after the check. An upstream 401
 * ends the donor session.
 */
export async function withDonorAccess<T>(
  handler: (accessToken: string) => Promise<T>,
  label: string,
): Promise<NextResponse> {
  try {
    const auth = await authorizeDonor();
    if (!auth.ok) return auth.response;
    return bffJson({ success: true, data: await handler(auth.accessToken) });
  } catch (error) {
    return failureResponse(error, label);
  }
}

/**
 * A PDF (statement, certificate) for the signed-in donor, streamed with
 * headers that can't run script (safeFileResponse). `path` is a gateway path
 * the caller built from checked parts.
 */
export async function proxyDonorFile(
  path: string,
  label: string,
  extraHeaders: Record<string, string> = {},
): Promise<Response> {
  try {
    const auth = await authorizeDonor();
    if (!auth.ok) return auth.response;

    const call = await upstreamFetch(
      path,
      { headers: { ...extraHeaders, Authorization: `Bearer ${auth.accessToken}`, Accept: "application/pdf, application/json" } },
      { label, timeoutMs: UPSTREAM_FILE_TIMEOUT_MS },
    );
    if (!call.response.ok) {
      if (call.response.status === 401) await clearDonorCookies();
      const body = await readUpstreamJson(call).catch(() => null);
      return bffError(upstreamError(call, body?.kind === "json" ? body.value : null));
    }
    call.settle();
    return safeFileResponse(call.response);
  } catch (error) {
    return failureResponse(error, label);
  }
}
