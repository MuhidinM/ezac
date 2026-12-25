import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { logEvent } from "@/lib/api/log";
import { ACCESS_TOKEN_COOKIE, PASSWORD_CHANGE_COOKIE, REFRESH_TOKEN_COOKIE, defaultDashboardPath } from "@/lib/auth/constants";
import { CSRF_ERROR_CODE, CSRF_PATH, hasValidCsrfToken } from "@/lib/auth/csrf";
import { decodeJwtPayload, getAppRolesFromPayload } from "@/lib/auth/jwt";
import { createRequestLimiter } from "@/lib/auth/rate-limit";
import { SESSION_CLOCK_COOKIE, endUpstream, readClock } from "@/lib/auth/session-clock";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, isUnlocalizedPath, splitLocale } from "@/lib/i18n/config";

/** BFF calls an account with a temporary password may still make. */
const PASSWORD_CHANGE_ALLOWED = new Set([
  "POST /bff/auth/me/password",
  "GET /bff/auth/session",
  "POST /bff/auth/logout",
  "POST /bff/auth/login",
  "GET /bff/auth/me",
  `GET ${CSRF_PATH}`,
]);

/** Public reads that never use the session (site images, calculator, certificate check). */
const PUBLIC_BFF_READS = ["/bff/media/", "/bff/zakat/calculator-config", "/bff/certificates/verify/"];

/**
 * Cookieless endpoints a browser posts to on its own, where a forged request
 * has nothing to abuse: the CSP report sink and the browser error report.
 * They work during a password change too, so its errors are reported.
 */
const COOKIELESS_POSTS = new Set(["/bff/csp-report", "/bff/client-error"]);

/**
 * Writes the Origin check never blocks. Sign-out must always work: if a
 * misconfigured proxy made the check refuse it, the cookies would stay and
 * /login would send the user straight back to the dashboard. The worst a
 * forged sign-out can do is sign someone out, and it still needs the CSRF
 * token, which no proxy setting can break. CSP reports are sent by the
 * browser itself, which may leave Origin out. (Our own error reports do send
 * it, so other sites can't use them to fill the log.) The donor sign-out
 * is exempt for the same reason as the staff one.
 */
const ORIGIN_CHECK_EXEMPT = new Set(["/bff/csp-report", "/bff/auth/logout", "/bff/donor/auth/sign-out"]);

/**
 * Writes that need no CSRF token: the two report sinks above, which use no
 * session, and the cache call the server makes to its other copy, which
 * answers on loopback only (app/bff/internal/expire-public).
 */
const CSRF_EXEMPT = new Set([...COOKIELESS_POSTS, "/bff/internal/expire-public"]);

/**
 * The donor BFF (public-site donor accounts). It has its own session, in
 * cookies scoped to this path that no other route receives, and its own
 * donor-only role check (lib/auth/donor-session.ts). The staff
 * password-change gate is about the staff session, so it doesn't apply here.
 */
const DONOR_BFF_PREFIX = "/bff/donor/";

/** Public Zakat QR payments (app/bff/zakat/pay): the open payment lives in its own path-scoped cookie. */
const QR_PAY_BFF = "/bff/zakat/pay";

/**
 * Query names that only a password, a one-time code or a token would have.
 * Addresses are kept in browser history and in web server logs, so nothing
 * secret may travel there (compared in lower case).
 */
const SECRET_QUERY_NAMES = new Set([
  "password",
  "currentpassword",
  "newpassword",
  "confirmpassword",
  "confirmnewpassword",
  "passwd",
  "pwd",
  "otp",
  "paymenttoken",
  "accesstoken",
  "refreshtoken",
]);

function hasSecretInQuery(request: NextRequest): boolean {
  return [...request.nextUrl.searchParams.keys()].some((name) => SECRET_QUERY_NAMES.has(name.toLowerCase()));
}

/** Loads the same page with GET and without any secret (or the login name sent with it) in the address. */
function reloadWithoutSecrets(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone();
  if (hasSecretInQuery(request)) {
    for (const name of [...url.searchParams.keys()]) {
      const lower = name.toLowerCase();
      if (SECRET_QUERY_NAMES.has(lower) || lower === "username" || lower === "phone") url.searchParams.delete(name);
    }
  }
  return NextResponse.redirect(url, { status: 303, headers: { "Cache-Control": "no-store" } });
}

function bffError(status: number, message: string, code?: string) {
  return NextResponse.json({ success: false, message, code }, { status, headers: { "Cache-Control": "no-store" } });
}

/** `host[:port]` as a URL with this scheme would print it, so default ports compare equal. */
function normalizedHost(host: string, protocol: string): string | null {
  try {
    return new URL(`${protocol}//${host.trim()}`).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Route handlers don't get the Origin check that Server Actions have, and
 * SameSite=Lax still lets a cross-site top-level POST through. So a write
 * whose Origin names another site is refused, and so is one the browser
 * itself marks cross-site (which needs no proxy setting to check). A request
 * with neither header is left to the CSRF token check that follows.
 */
function crossSiteWrite(request: NextRequest): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return true;

  const origin = request.headers.get("origin");
  if (!origin) return false;

  let originUrl: URL;
  try {
    originUrl = new URL(origin);
  } catch {
    logRefusal(request, origin); // "null" (sandboxed frames, some redirects) or garbage.
    return true;
  }
  const originHost = originUrl.host.toLowerCase();

  const candidates = [
    request.headers.get("host"),
    ...(request.headers.get("x-forwarded-host")?.split(",") ?? []),
  ];
  for (const candidate of candidates) {
    if (candidate && normalizedHost(candidate, originUrl.protocol) === originHost) return false;
  }

  // The public address, for a reverse proxy that rewrites Host and sets no X-Forwarded-Host.
  const siteUrl = process.env.SITE_URL;
  if (siteUrl) {
    try {
      if (new URL(siteUrl).origin === originUrl.origin) return false;
    } catch {
      // A malformed SITE_URL simply doesn't match.
    }
    logRefusal(request, origin);
    return true;
  }

  // nginx sends Host: 127.0.0.1:3000 by default (proxy_set_header Host is not
  // set) and no X-Forwarded-Host. Without SITE_URL the public origin is then
  // unknown, and refusing would block every save on the site. Let it through
  // (SameSite=Lax cookies still keep the session off cross-site POSTs) and say
  // once in the log how to turn the check on.
  if (isLoopbackHost(request.headers.get("host"))) {
    warnOriginUnverifiable();
    return false;
  }
  logRefusal(request, origin);
  return true;
}

// One line per origin per process start, so a misconfigured proxy shows up in
// the server log (not only as a 403 in the browser) without an attack flooding it.
const refusedOrigins = new Set<string>();
function logRefusal(request: NextRequest, origin: string) {
  if (refusedOrigins.has(origin) || refusedOrigins.size >= 50) return;
  refusedOrigins.add(origin);
  logEvent("warn", "origin_refused", {
    origin: origin.slice(0, 100),
    host: request.headers.get("host")?.slice(0, 100),
    forwardedHost: request.headers.get("x-forwarded-host")?.slice(0, 100),
    siteUrl: process.env.SITE_URL ?? "unset",
    message:
      "refused a /bff write from another origin. If this is the site's own address, set SITE_URL to that exact " +
      "origin (scheme, host and port) or have nginx send `proxy_set_header Host $http_host;`.",
  });
}

function isLoopbackHost(host: string | null): boolean {
  if (!host) return false;
  const name = host.trim().toLowerCase().replace(/:\d+$/, "");
  return name === "localhost" || name === "127.0.0.1" || name === "[::1]" || name.endsWith(".localhost");
}

let originWarningLogged = false;
function warnOriginUnverifiable() {
  if (originWarningLogged) return;
  originWarningLogged = true;
  logEvent("warn", "origin_unverifiable", {
    message:
      "cannot check the Origin of /bff writes: the reverse proxy sends Host as a loopback address and no X-Forwarded-Host. Set SITE_URL to the exact public origin (scheme, host and port), or add `proxy_set_header Host $http_host;` in nginx ($host drops the port).",
  });
}

// At most 20 lines a minute, so refused requests can't fill the log.
const csrfLog = createRequestLimiter({ perKey: 20, total: 20 });
function logCsrfRefusal(method: string, pathname: string) {
  if (!csrfLog.allow(null)) return;
  logEvent("warn", "csrf_refused", { method, path: pathname.slice(0, 200) });
}

function allowedDuringPasswordChange(method: string, pathname: string): boolean {
  if (PASSWORD_CHANGE_ALLOWED.has(`${method} ${pathname}`)) return true;
  if (COOKIELESS_POSTS.has(pathname)) return true;
  if (pathname.startsWith(DONOR_BFF_PREFIX)) return true;
  // Paying Zakat by QR is public and keeps its own cookie, like the donor BFF.
  if (pathname === QR_PAY_BFF || pathname.startsWith(`${QR_PAY_BFF}/`)) return true;
  return (method === "GET" || method === "HEAD") && PUBLIC_BFF_READS.some((prefix) => pathname.startsWith(prefix));
}

function guardBff(request: NextRequest): NextResponse | null {
  const method = request.method.toUpperCase();
  const pathname = request.nextUrl.pathname.replace(/\/+$/, "") || "/";

  if (method !== "GET" && method !== "HEAD" && !ORIGIN_CHECK_EXEMPT.has(pathname) && crossSiteWrite(request)) {
    return bffError(403, "This request came from another website and was blocked.");
  }

  if (method !== "GET" && method !== "HEAD" && !CSRF_EXEMPT.has(pathname) && !hasValidCsrfToken(request)) {
    logCsrfRefusal(method, pathname);
    return bffError(403, "This page is out of date. Reload it and try again.", CSRF_ERROR_CODE);
  }

  // Same rule as the dashboard redirect below, for the API: a temporary
  // password only opens the change-password screen. The auth service should
  // enforce this too; this closes the BFF side.
  if (request.cookies.get(PASSWORD_CHANGE_COOKIE)?.value && !allowedDuringPasswordChange(method, pathname)) {
    return bffError(403, "Change your temporary password first.");
  }

  return null;
}

/**
 * Public pages live under app/[lang]. English keeps the plain URLs: "/about"
 * is served from /en/about (a rewrite, so the address bar stays "/about"),
 * and "/en/about" redirects to "/about" so each page has one English address.
 * A visitor who picked another language in the switcher (LOCALE_COOKIE) is
 * sent from a plain URL to that language's prefix.
 *
 * "/en/..." is also how the switcher asks for English explicitly (even in a
 * new tab, where its click handler doesn't run): the redirect saves English
 * as the choice, and is not cached, or a cached redirect would skip that.
 */
function routePublicPage(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const { locale, path } = splitLocale(pathname);

  if (locale === DEFAULT_LOCALE) {
    const url = request.nextUrl.clone();
    url.pathname = path;
    const response = NextResponse.redirect(url, 308);
    response.headers.set("Cache-Control", "private, no-store");
    if (request.cookies.get(LOCALE_COOKIE)?.value !== DEFAULT_LOCALE) {
      response.cookies.set(LOCALE_COOKIE, DEFAULT_LOCALE, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    }
    return response;
  }
  if (locale) return NextResponse.next();

  const preferred = request.cookies.get(LOCALE_COOKIE)?.value;
  if (isLocale(preferred) && preferred !== DEFAULT_LOCALE) {
    const url = request.nextUrl.clone();
    url.pathname = path === "/" ? `/${preferred}` : `/${preferred}${path}`;
    return NextResponse.redirect(url, 307);
  }

  const url = request.nextUrl.clone();
  url.pathname = path === "/" ? `/${DEFAULT_LOCALE}` : `/${DEFAULT_LOCALE}${path}`;
  return NextResponse.rewrite(url);
}

/**
 * The signed-in user's home page (My branch or Overview), read from the
 * access token's roles. This only picks a page to show: the dashboard checks
 * the session itself. Without a readable token (only the refresh cookie is
 * left) it is Overview, and the dashboard's role guard moves a branch officer on.
 */
function roleHome(accessToken: string | undefined): string {
  const payload = accessToken ? decodeJwtPayload(accessToken) : null;
  return payload ? defaultDashboardPath(getAppRolesFromPayload(payload)) : "/dashboard";
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // No Server Actions in this app; scanners post fake ones (Next-Action: x).
  if (request.headers.has("next-action")) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  // Dot-folders other than /.well-known are never ours (/.env, /.git/config).
  if (/^\/\.(?!well-known(\/|$))/.test(pathname)) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  if (pathname.startsWith("/bff/")) {
    if (hasSecretInQuery(request)) {
      return bffError(400, "Passwords and codes can't be sent in the address.");
    }
    return guardBff(request) ?? NextResponse.next();
  }

  // Forms are sent by script to /bff. A POST to a page is a form submitted
  // before the scripts had loaded (method="post" keeps its fields out of the
  // address): show the page again. A secret in the address is never used.
  const isRead = request.method === "GET" || request.method === "HEAD";
  if (!isRead || hasSecretInQuery(request)) {
    return reloadWithoutSecrets(request);
  }

  if (!isUnlocalizedPath(pathname)) {
    return routePublicPage(request);
  }

  // The access cookie expires with the token (~5 min); a refresh cookie still
  // counts as signed in because API calls renew the access token.
  // A session that was idle or open too long doesn't: the sign-in page opens,
  // and the next API call or sign-in replaces what is left of it.
  const access = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  const hasTokens = !!(access || refresh);
  const signedIn =
    hasTokens && !!readClock("staff", request.cookies.get(SESSION_CLOCK_COOKIE.staff)?.value, { access, refresh });

  if (pathname.startsWith("/dashboard") && !signedIn) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    if (hasTokens) {
      loginUrl.searchParams.set("reason", "ended");
      endUpstream(refresh);
    }
    return NextResponse.redirect(loginUrl);
  }

  // An account with a temporary password can't use the dashboard until it sets its own.
  if (pathname.startsWith("/dashboard") && request.cookies.get(PASSWORD_CHANGE_COOKIE)?.value) {
    const changeUrl = new URL("/login/change-password", request.url);
    changeUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(changeUrl);
  }

  if (pathname === "/login/change-password" && !signedIn) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if ((pathname === "/login" || pathname === "/login/") && signedIn && !request.cookies.get(PASSWORD_CHANGE_COOKIE)?.value) {
    const redirectTo = request.nextUrl.searchParams.get("redirect");
    const destination =
      redirectTo && redirectTo.startsWith("/dashboard")
        ? redirectTo
        : roleHome(access);
    return NextResponse.redirect(new URL(destination, request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Every request except Next's own assets: public pages need locale routing,
  // /dashboard and /login the session checks, /bff the API guards. Files from
  // public/ pass straight through (isUnlocalizedPath).
  matcher: ["/((?!_next/static|_next/image|_next/data|favicon.ico).*)"],
};
