/**
 * An HTTP-only test host (no TLS in front of the app) can opt out of Secure
 * cookies with ALLOW_INSECURE_AUTH_COOKIES=true. Never set it in production.
 */
function insecureCookiesAllowed(): boolean {
  return process.env.ALLOW_INSECURE_AUTH_COOKIES === "true";
}

function isHttpsRequest(forwardedProto: string | null, url?: string): boolean {
  if (forwardedProto) {
    return forwardedProto.split(",")[0]?.trim() === "https";
  }
  if (!url) return false;
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}

/** Whether cookies get the Secure flag. Also used by proxy.ts, so nothing here may need a request scope. */
export function secureCookies(forwardedProto: string | null, url?: string): boolean {
  if (process.env.NODE_ENV === "production" && !insecureCookiesAllowed()) return true;
  return isHttpsRequest(forwardedProto, url);
}
