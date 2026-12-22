import "server-only";

import { cookies } from "next/headers";

import { csrfCookieName, isCsrfToken, newCsrfToken } from "@/lib/auth/csrf";
import { secureCookies } from "@/lib/auth/secure-cookies";

function isSecure(request: Request): boolean {
  return secureCookies(request.headers.get("x-forwarded-proto"), request.url);
}

/** A new token for this browser. Called at sign-in and sign-out, so a token never outlives the session it was for. */
export async function rotateCsrfToken(request: Request): Promise<string> {
  const secure = isSecure(request);
  const token = newCsrfToken();
  // No maxAge: it goes when the browser closes, and a page then asks for another.
  (await cookies()).set(csrfCookieName(secure), token, { httpOnly: true, sameSite: "strict", path: "/", secure });
  return token;
}

/** This browser's token, made on first use. */
export async function currentCsrfToken(request: Request): Promise<string> {
  const value = (await cookies()).get(csrfCookieName(isSecure(request)))?.value;
  return isCsrfToken(value) ? value : rotateCsrfToken(request);
}
