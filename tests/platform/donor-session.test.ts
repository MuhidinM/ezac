import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ACCESS_TOKEN_COOKIE,
  DONOR_ACCESS_TOKEN_COOKIE,
  DONOR_COOKIE_PATH,
  DONOR_REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  isAppUserOnly,
  isDonorOnly,
} from "@/lib/auth/constants";
import { authorizeDonor } from "@/lib/auth/donor-session";
import { sessionFlags } from "@/lib/auth/session";
import { POST as donorSignIn } from "@/app/bff/donor/auth/sign-in/route";
import { POST as staffLogin } from "@/app/bff/auth/login/route";

import { signedInCookies } from "./fixtures/session";
import { accessToken, fakeCookies, jsonResponse, type FakeCookieStore } from "./fixtures/tokens";

vi.mock("server-only", () => ({}));

const cookieStore: { current: FakeCookieStore } = { current: fakeCookies() };

vi.mock("next/headers", () => ({
  cookies: async () => cookieStore.current,
  headers: async () => new Headers(),
}));

const API_BASE_URL = process.env.API_BASE_URL;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  process.env.API_BASE_URL = "https://gateway.test";
  cookieStore.current = fakeCookies();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  if (API_BASE_URL === undefined) delete process.env.API_BASE_URL;
  else process.env.API_BASE_URL = API_BASE_URL;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Answers by gateway path; anything else fails the test. */
function gateway(routes: Record<string, () => Response>) {
  fetchMock.mockImplementation(async (url: URL) => {
    const path = new URL(String(url)).pathname;
    const route = routes[path];
    if (!route) throw new Error(`unexpected gateway call ${path}`);
    return route();
  });
}

function loginAnswer(roles: string[]) {
  return () =>
    jsonResponse({
      success: true,
      data: { accessToken: accessToken(roles), refreshToken: "refresh-1", expiresIn: 300, passwordChangeRequired: false },
    });
}

let ip = 0;
function postJson(url: string, body: unknown) {
  ip += 1;
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Real-IP": `10.0.0.${ip}` },
    body: JSON.stringify(body),
  });
}

describe("role helpers", () => {
  it("knows a donor account: DONOR and no staff or household role", () => {
    expect(isDonorOnly(["DONOR", "offline_access"])).toBe(true);
    expect(isDonorOnly(["donor"])).toBe(true);
    expect(isDonorOnly(["DONOR", "BENEFICIARY"])).toBe(false);
    expect(isDonorOnly(["DONOR", "ADMIN"])).toBe(false);
    expect(isDonorOnly(["FIELD_OFFICER"])).toBe(false);
    expect(isDonorOnly([])).toBe(false);
  });

  it("treats donors and households as app users, never as staff", () => {
    expect(isAppUserOnly(["DONOR"])).toBe(true);
    expect(isAppUserOnly(["BENEFICIARY"])).toBe(true);
    expect(isAppUserOnly(["DONOR", "BRANCH"])).toBe(false);
    const flags = sessionFlags(["DONOR"]);
    expect(flags.isStaff || flags.isAdmin || flags.isBranch).toBe(false);
  });
});

describe("authorizeDonor", () => {
  it("reads only the donor cookies: a staff session is not a donor session", async () => {
    cookieStore.current = fakeCookies(signedInCookies({ [ACCESS_TOKEN_COOKIE]: accessToken(["ADMIN"]), [REFRESH_TOKEN_COOKIE]: "r" }));
    const auth = await authorizeDonor();
    expect(!auth.ok && auth.response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("lets a donor token through without asking the gateway", async () => {
    cookieStore.current = fakeCookies(signedInCookies({ [DONOR_ACCESS_TOKEN_COOKIE]: accessToken(["DONOR"]) }));
    const auth = await authorizeDonor();
    expect(auth.ok).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([["ADMIN"], ["FIELD_OFFICER"], ["BRANCH"], ["BENEFICIARY"], ["DONOR", "BENEFICIARY"]])(
    "refuses a %s token in the donor cookies and drops it",
    async (...roles) => {
      cookieStore.current = fakeCookies(signedInCookies({
        [DONOR_ACCESS_TOKEN_COOKIE]: accessToken(roles),
        [DONOR_REFRESH_TOKEN_COOKIE]: "r",
      }));
      const auth = await authorizeDonor();
      expect(!auth.ok && auth.response.status).toBe(403);
      expect(cookieStore.current.values.size).toBe(0);
    },
  );

  it("asks /me when the token carries no role, and refuses a staff account there", async () => {
    cookieStore.current = fakeCookies(signedInCookies({ [DONOR_ACCESS_TOKEN_COOKIE]: accessToken([]) }));
    gateway({ "/api/auth/v1/me": () => jsonResponse({ success: true, data: { sub: "u", roles: ["ADMIN"] } }) });
    const auth = await authorizeDonor();
    expect(!auth.ok && auth.response.status).toBe(403);
  });
});

describe("donor sign-in", () => {
  it("signs a donor in with cookies that only the donor BFF receives", async () => {
    gateway({ "/api/auth/v1/login": loginAnswer(["DONOR"]) });
    const response = await donorSignIn(
      postJson("https://ezac.example/bff/donor/auth/sign-in", { phone: "0911000001", password: "Example#Pass1" }),
    );
    expect(response.status).toBe(200);
    expect(cookieStore.current.values.has(DONOR_ACCESS_TOKEN_COOKIE)).toBe(true);
    expect(cookieStore.current.options.get(DONOR_ACCESS_TOKEN_COOKIE)).toMatchObject({
      path: DONOR_COOKIE_PATH,
      httpOnly: true,
    });
    expect(cookieStore.current.options.get(DONOR_REFRESH_TOKEN_COOKIE)).toMatchObject({ path: DONOR_COOKIE_PATH });
    // Never the staff cookies.
    expect(cookieStore.current.values.has(ACCESS_TOKEN_COOKIE)).toBe(false);
  });

  it.each([["ADMIN"], ["BRANCH"], ["BENEFICIARY"]])("refuses a %s account and ends its new session", async (role) => {
    const calls: string[] = [];
    fetchMock.mockImplementation(async (url: URL) => {
      const path = new URL(String(url)).pathname;
      calls.push(path);
      if (path === "/api/auth/v1/login") return loginAnswer([role])();
      if (path === "/api/auth/v1/logout") return jsonResponse({ success: true });
      throw new Error(`unexpected gateway call ${path}`);
    });
    const response = await donorSignIn(
      postJson("https://ezac.example/bff/donor/auth/sign-in", { phone: "0911000002", password: "Example#Pass1" }),
    );
    expect(response.status).toBe(403);
    expect(((await response.json()) as { code?: string }).code).toBe("NOT_DONOR_ACCOUNT");
    expect(cookieStore.current.values.size).toBe(0);
    expect(calls).toContain("/api/auth/v1/logout");
  });

  it("refuses a form that isn't JSON", async () => {
    const response = await donorSignIn(
      new Request("https://ezac.example/bff/donor/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: "phone=0911000001&password=x",
      }),
    );
    expect(response.status).toBe(415);
  });
});

describe("staff sign-in", () => {
  it("refuses a donor-only account", async () => {
    gateway({
      "/api/auth/v1/login": loginAnswer(["DONOR"]),
      "/api/auth/v1/me": () => jsonResponse({ success: true, data: { sub: "u", roles: ["DONOR"] } }),
    });
    const response = await staffLogin(
      postJson("https://ezac.example/bff/auth/login", { username: "0911000003", password: "Example#Pass1" }),
    );
    expect(response.status).toBe(403);
    expect(cookieStore.current.values.has(ACCESS_TOKEN_COOKIE)).toBe(false);
  });

  it("refuses a donor-only account even with TRUST_ROLELESS_ACCOUNTS", async () => {
    const saved = process.env.TRUST_ROLELESS_ACCOUNTS;
    process.env.TRUST_ROLELESS_ACCOUNTS = "true";
    try {
      gateway({
        "/api/auth/v1/login": loginAnswer(["DONOR"]),
        "/api/auth/v1/me": () => jsonResponse({ success: true, data: { sub: "u", roles: ["DONOR"] } }),
      });
      const response = await staffLogin(
        postJson("https://ezac.example/bff/auth/login", { username: "0911000004", password: "Example#Pass1" }),
      );
      expect(response.status).toBe(403);
    } finally {
      if (saved === undefined) delete process.env.TRUST_ROLELESS_ACCOUNTS;
      else process.env.TRUST_ROLELESS_ACCOUNTS = saved;
    }
  });
});
