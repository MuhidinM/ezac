import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET as csrfRoute } from "@/app/bff/csrf/route";
import { POST as staffLogout } from "@/app/bff/auth/logout/route";
import { bffFetch, forgetCsrfToken } from "@/lib/api/bff-fetch";
import { CSRF_HEADER, csrfCookieName, newCsrfToken } from "@/lib/auth/csrf";
import { proxy } from "@/proxy";

import { fakeCookies, jsonResponse, type FakeCookieStore } from "../platform/fixtures/tokens";

/** INSA finding 2 (21 December 2026): writes were checked by Origin only, with no CSRF token. */

vi.mock("server-only", () => ({}));

const cookieStore: { current: FakeCookieStore } = { current: fakeCookies() };
vi.mock("next/headers", () => ({
  cookies: async () => cookieStore.current,
  headers: async () => new Headers({ "x-forwarded-proto": "https" }),
}));

const COOKIE = csrfCookieName(true);

beforeEach(() => {
  cookieStore.current = fakeCookies();
  forgetCsrfToken();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function write(path: string, options: { method?: string; cookie?: string; header?: string; headers?: Record<string, string> } = {}) {
  const headers = new Headers({ host: "ezac.example", origin: "https://ezac.example", ...options.headers });
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.header) headers.set(CSRF_HEADER, options.header);
  return proxy(new NextRequest(`https://ezac.example${path}`, { method: options.method ?? "POST", headers }));
}

const passes = (response: Response) => response.headers.get("x-middleware-next") === "1";

describe("every /bff write needs the token", () => {
  it.each([
    ["POST", "/bff/auth/login"],
    ["POST", "/bff/auth/logout"],
    ["POST", "/bff/auth/me/password"],
    ["PATCH", "/bff/auth/me"],
    ["POST", "/bff/payments-admin/disbursements"],
    ["PUT", "/bff/zakat-admin/causes/1"],
    ["DELETE", "/bff/donor/me"],
    ["POST", "/bff/donor/auth/sign-in"],
    ["POST", "/bff/donor/auth/sign-out"],
    ["POST", "/bff/zakat/pay"],
  ])("refuses %s %s without it, even from our own origin", async (method, path) => {
    const response = write(path, { method });
    expect(response.status).toBe(403);
    expect(((await response.json()) as { code: string }).code).toBe("CSRF_TOKEN_INVALID");
  });

  it("accepts a header that matches the cookie", () => {
    const token = newCsrfToken();
    expect(passes(write("/bff/auth/me/password", { cookie: `${COOKIE}=${token}`, header: token }))).toBe(true);
  });

  it("refuses a different, missing or malformed token", () => {
    const token = newCsrfToken();
    const cookie = `${COOKIE}=${token}`;
    expect(write("/bff/auth/me/password", { cookie, header: newCsrfToken() }).status).toBe(403);
    expect(write("/bff/auth/me/password", { cookie }).status).toBe(403);
    expect(write("/bff/auth/me/password", { header: token }).status).toBe(403);
    // Matching, but not something we made.
    expect(write("/bff/auth/me/password", { cookie: `${COOKIE}=x`, header: "x" }).status).toBe(403);
  });

  it("ignores the cookie name without the __Host- prefix over HTTPS: another subdomain could set that one", () => {
    const token = newCsrfToken();
    expect(write("/bff/auth/login", { cookie: `${csrfCookieName(false)}=${token}`, header: token }).status).toBe(403);
  });

  it("still refuses another origin when the token is right", () => {
    const token = newCsrfToken();
    const headers = { origin: "https://evil.example" };
    expect(write("/bff/auth/me/password", { cookie: `${COOKIE}=${token}`, header: token, headers }).status).toBe(403);
  });

  it("refuses what the browser itself marks cross-site, even when the Origin can't be checked", () => {
    const token = newCsrfToken();
    const headers = { host: "127.0.0.1:3000", "sec-fetch-site": "cross-site" };
    expect(write("/bff/auth/me/password", { cookie: `${COOKIE}=${token}`, header: token, headers }).status).toBe(403);
  });

  it("asks nothing of reads, the report sinks or the loopback cache call", () => {
    expect(passes(write("/bff/backoffice/admin/branches", { method: "GET" }))).toBe(true);
    expect(passes(write("/bff/csp-report"))).toBe(true);
    expect(passes(write("/bff/client-error"))).toBe(true);
    expect(passes(write("/bff/internal/expire-public"))).toBe(true);
  });
});

describe("GET /bff/csrf", () => {
  const ask = async () =>
    ((await (await csrfRoute(new Request("https://ezac.example/bff/csrf"))).json()) as { data: { token: string } }).data.token;

  it("makes a token once and sets it in a cookie no script or other site can use", async () => {
    const token = await ask();
    expect(cookieStore.current.values.get(COOKIE)).toBe(token);
    expect(cookieStore.current.options.get(COOKIE)).toMatchObject({ httpOnly: true, secure: true, sameSite: "strict", path: "/" });
    expect(await ask()).toBe(token);
  });

  it("replaces a cookie value it didn't make", async () => {
    cookieStore.current = fakeCookies({ [COOKIE]: "fixed-by-attacker" });
    expect(await ask()).not.toBe("fixed-by-attacker");
  });

  it("works while a temporary password is being changed", () => {
    expect(passes(write("/bff/csrf", { method: "GET", cookie: "ezac_password_change=1" }))).toBe(true);
  });

  it("changes at sign-out, so the next person gets another one", async () => {
    const token = await ask();
    await staffLogout(new Request("https://ezac.example/bff/auth/logout", { method: "POST" }));
    expect(await ask()).not.toBe(token);
  });
});

describe("bffFetch", () => {
  function server(answers: Record<string, (init?: RequestInit) => Response>) {
    const calls: { path: string; token: string | null }[] = [];
    vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
      calls.push({ path, token: new Headers(init?.headers).get(CSRF_HEADER) });
      return answers[path](init);
    });
    return calls;
  }
  const tokens = (...values: string[]) => () => jsonResponse({ success: true, data: { token: values.length > 1 ? values.shift() : values[0] } });

  it("sends the token with a write, asks for it once, and leaves reads alone", async () => {
    const calls = server({ "/bff/csrf": tokens("t1"), "/bff/x": () => jsonResponse({ success: true }) });
    await bffFetch("/bff/x");
    await Promise.all([bffFetch("/bff/x", { method: "POST" }), bffFetch("/bff/x", { method: "DELETE" })]);
    expect(calls.filter((call) => call.path === "/bff/csrf")).toHaveLength(1);
    expect(calls.filter((call) => call.path === "/bff/x").map((call) => call.token)).toEqual([null, "t1", "t1"]);
  });

  it("gets a new token and tries once more when the old one is refused (signed in again in another tab)", async () => {
    const calls = server({
      "/bff/csrf": tokens("old", "new"),
      "/bff/x": (init) =>
        new Headers(init?.headers).get(CSRF_HEADER) === "new"
          ? jsonResponse({ success: true })
          : jsonResponse({ success: false, code: "CSRF_TOKEN_INVALID" }, 403),
    });
    expect((await bffFetch("/bff/x", { method: "POST" })).status).toBe(200);
    expect(calls.map((call) => call.path)).toEqual(["/bff/csrf", "/bff/x", "/bff/csrf", "/bff/x"]);
  });

  it("asks for the new token after signing in or out", async () => {
    const calls = server({ "/bff/csrf": tokens("before", "after"), "/bff/auth/login": () => jsonResponse({}), "/bff/x": () => jsonResponse({}) });
    await bffFetch("/bff/auth/login", { method: "POST" });
    await bffFetch("/bff/x", { method: "POST" });
    expect(calls.map((call) => call.token)).toEqual([null, "before", null, "after"]);
  });

  it("doesn't repeat a write refused for any other reason", async () => {
    const calls = server({ "/bff/csrf": tokens("t1"), "/bff/x": () => jsonResponse({ success: false, code: "ROLE" }, 403) });
    const response = await bffFetch("/bff/x", { method: "POST" });
    expect(((await response.json()) as { code: string }).code).toBe("ROLE");
    expect(calls).toHaveLength(2);
  });
});
