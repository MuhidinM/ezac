import { CSRF_ERROR_CODE, CSRF_HEADER, CSRF_PATH } from "@/lib/auth/csrf";

/**
 * fetch() for our own /bff API. A write carries the CSRF token proxy.ts asks
 * for; a read goes out as it is. Every write from the browser must use this
 * (or apiClient or donorRequest, which do), or it is refused with 403.
 */

/** One request for the token, shared by every write on the page. */
let pending: Promise<string | null> | null = null;

async function requestToken(): Promise<string | null> {
  const response = await fetch(CSRF_PATH, { cache: "no-store", credentials: "same-origin" });
  const body = (await response.json().catch(() => null)) as { data?: { token?: unknown } } | null;
  const token = body?.data?.token;
  return response.ok && typeof token === "string" ? token : null;
}

function csrfToken(): Promise<string | null> {
  if (!pending) {
    const request = requestToken();
    pending = request;
    const drop = () => {
      if (pending === request) pending = null;
    };
    // Offline or no answer: the next write asks again.
    request.then((token) => token ?? drop(), drop);
  }
  return pending;
}

/** Calls that start or end a session: the server changes the token with them. */
const SESSION_CHANGE = /\/auth\/(login|logout|sign-in|sign-out|sign-up\/[^/]+\/verify)$/;

/** The next write asks for the token again. */
export function forgetCsrfToken(): void {
  pending = null;
}

async function tokenRefused(response: Response): Promise<boolean> {
  if (response.status !== 403) return false;
  const body = (await response.clone().json().catch(() => null)) as { code?: unknown } | null;
  return body?.code === CSRF_ERROR_CODE;
}

/** Throws like fetch() when there is no connection. */
export async function bffFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") return fetch(path, init);

  const send = async () => {
    const headers = new Headers(init.headers);
    const token = await csrfToken();
    if (token) headers.set(CSRF_HEADER, token);
    return fetch(path, { ...init, headers });
  };
  const response = await send();
  if (!(await tokenRefused(response))) {
    if (response.ok && SESSION_CHANGE.test(path)) forgetCsrfToken();
    return response;
  }
  // Another tab signed in or out, so the token changed. The refused write
  // never reached a route, so sending it again can't do anything twice.
  forgetCsrfToken();
  return send();
}
