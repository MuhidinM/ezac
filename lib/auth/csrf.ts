import { secureCookies } from "@/lib/auth/secure-cookies";

/**
 * The CSRF token every /bff write must carry. A random value is kept in an
 * HttpOnly cookie; our pages read the same value from GET /bff/csrf and send
 * it in a header (lib/api/bff-fetch.ts), and proxy.ts compares the two.
 * Another site can make a browser send the cookie, but it can neither read
 * the value nor set the header. No server state, so it works across restarts
 * and the blue and green copies.
 */
export const CSRF_HEADER = "x-csrf-token";
export const CSRF_PATH = "/bff/csrf";
export const CSRF_ERROR_CODE = "CSRF_TOKEN_INVALID";

/** 32 random bytes in base64url. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

/**
 * With Secure cookies the name has the __Host- prefix: browsers then refuse
 * the cookie from any other host (a subdomain included) or over plain HTTP,
 * so nobody else can plant a value they know.
 */
export function csrfCookieName(secure: boolean): string {
  return secure ? "__Host-ezac_csrf" : "ezac_csrf";
}

export function newCsrfToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function isCsrfToken(value: string | null | undefined): value is string {
  return typeof value === "string" && TOKEN.test(value);
}

/** Compared without stopping at the first difference, so timing says nothing about the value. */
function sameToken(a: string, b: string): boolean {
  let difference = a.length ^ b.length;
  for (let i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

type CookieReader = { get(name: string): { value: string } | undefined };

/** True when the request's header carries the token in its cookie. */
export function hasValidCsrfToken(request: { url: string; headers: Headers; cookies: CookieReader }): boolean {
  const secure = secureCookies(request.headers.get("x-forwarded-proto"), request.url);
  const cookie = request.cookies.get(csrfCookieName(secure))?.value;
  const header = request.headers.get(CSRF_HEADER);
  return isCsrfToken(cookie) && isCsrfToken(header) && sameToken(cookie, header);
}
