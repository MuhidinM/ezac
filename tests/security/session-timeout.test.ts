import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as staffLogin } from "@/app/bff/auth/login/route";
import { GET as staffSession } from "@/app/bff/auth/session/route";
import { POST as donorSignIn } from "@/app/bff/donor/auth/sign-in/route";
import {
  ACCESS_TOKEN_COOKIE,
  DONOR_ACCESS_TOKEN_COOKIE,
  DONOR_REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "@/lib/auth/constants";
import { proxy } from "@/proxy";

import { epoch, fakeCookies, jsonResponse, makeJwt, type FakeCookieStore } from "../platform/fixtures/tokens";

/**
 * INSA finding 4 (23 December 2026): the idle limit was only a timer in the
 * browser. The server must end an idle or old session itself.
 */

vi.mock("server-only", () => ({}));

const cookieStore: { current: FakeCookieStore } = { current: fakeCookies() };
vi.mock("next/headers", () => ({
  cookies: async () => cookieStore.current,
  headers: async () => new Headers(),
}));

const MINUTE = 60_000;
const START = Date.parse("2026-12-25T06:00:00Z");
const STAFF_CLOCK = "ezac_session";
const DONOR_CLOCK = "ezac_donor_session";
const API_BASE_URL = process.env.API_BASE_URL;
let calls: string[] = [];
let role = "ADMIN";
let serial = 0;

/** The gateway: tokens live 5 minutes and it never ends a session by itself. */
function gateway(url: URL | string): Response {
  const path = new URL(String(url)).pathname;
  calls.push(path);
  if (path === "/api/auth/v1/login" || path === "/api/auth/v1/refresh") {
    serial += 1;
    return jsonResponse({
      success: true,
      data: {
        accessToken: makeJwt({ sub: "u-1", exp: epoch(300), n: serial, realm_access: { roles: [role] } }),
        refreshToken: makeJwt({ sid: "s-1", exp: epoch(36_000), n: serial }),
        expiresIn: 300,
      },
    });
  }
  if (path === "/api/auth/v1/me") {
    return jsonResponse({ success: true, data: { sub: "u-1", roles: [role], email: null, phone: null, displayName: "Test" } });
  }
  return jsonResponse({ success: true, data: null });
}

function signIn(kind: "staff" | "donor") {
  serial += 1;
  const init = (body: unknown) => ({
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Real-IP": `10.9.0.${serial}` },
    body: JSON.stringify(body),
  });
  return kind === "staff"
    ? staffLogin(new Request("https://ezac.example/bff/auth/login", init({ username: `user${serial}`, password: "x" })))
    : donorSignIn(new Request("https://ezac.example/bff/donor/auth/sign-in", init({ phone: "0911000001", password: "x" })));
}

const after = (minutes: number) => vi.setSystemTime(Date.now() + minutes * MINUTE);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(START);
  process.env.API_BASE_URL = "https://gateway.test";
  cookieStore.current = fakeCookies();
  calls = [];
  role = "ADMIN";
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => gateway(url)));
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => {
  if (API_BASE_URL === undefined) delete process.env.API_BASE_URL;
  else process.env.API_BASE_URL = API_BASE_URL;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("staff session", () => {
  beforeEach(async () => {
    expect((await signIn("staff")).status).toBe(200);
  });

  it("goes on while it is used, up to 10 hours", async () => {
    for (let minutes = 0; minutes < 9.5 * 60; minutes += 10) {
      after(10);
      expect((await staffSession()).status).toBe(200);
    }
  });

  it("ends after the idle limit, although the gateway would renew it", async () => {
    after(23);
    calls = [];
    expect((await staffSession()).status).toBe(401);
    expect(calls).not.toContain("/api/auth/v1/refresh");
    expect(cookieStore.current.values.has(ACCESS_TOKEN_COOKIE)).toBe(false);
    expect(cookieStore.current.values.has(REFRESH_TOKEN_COOKIE)).toBe(false);
  });

  it("ends the session at the auth service too", async () => {
    after(23);
    calls = [];
    await staffSession();
    expect(calls).toContain("/api/auth/v1/logout");
  });

  it("ends 10 hours after sign-in, however busy", async () => {
    for (let minutes = 0; minutes < 10 * 60; minutes += 10) {
      after(10);
      await staffSession();
    }
    after(1);
    expect((await staffSession()).status).toBe(401);
  });

  it.each([
    ["deleted", () => undefined],
    ["moved forward", (value: string) => value.replace(/\d{10}/g, (at) => String(Number(at) + 86_400))],
    ["made up", () => "nonsense"],
  ])("refuses a session whose times were %s", async (_name, change) => {
    const value = cookieStore.current.values.get(STAFF_CLOCK);
    expect(value).toBeTruthy();
    const next = change(value ?? "");
    if (next === undefined) cookieStore.current.values.delete(STAFF_CLOCK);
    else cookieStore.current.values.set(STAFF_CLOCK, next);
    expect((await staffSession()).status).toBe(401);
  });

  it("does not take the times of another session", async () => {
    cookieStore.current.values.set(REFRESH_TOKEN_COOKIE, makeJwt({ sid: "someone-else", exp: epoch(3600) }));
    expect((await staffSession()).status).toBe(401);
  });

  function open(path: string) {
    const cookie = [...cookieStore.current.values].map(([name, value]) => `${name}=${value}`).join("; ");
    return proxy(new NextRequest(`https://ezac.example${path}`, { headers: { host: "ezac.example", cookie } }));
  }

  it("opens portal pages only while the session is good", () => {
    expect(open("/dashboard").headers.get("x-middleware-next")).toBe("1");
    after(23);
    const response = open("/dashboard/households");
    const target = new URL(response.headers.get("location") ?? "");
    expect(target.pathname).toBe("/login");
    expect(target.searchParams.get("redirect")).toBe("/dashboard/households");
    expect(target.searchParams.get("reason")).toBe("ended");
  });

  it("shows the sign-in page once the session is over, instead of going back to the portal", () => {
    expect(open("/login").headers.get("location")).toContain("/dashboard");
    after(23);
    expect(open("/login").headers.get("x-middleware-next")).toBe("1");
  });
});

describe("donor session", () => {
  beforeEach(async () => {
    role = "DONOR";
    expect((await signIn("donor")).status).toBe(200);
  });

  async function donorStatus() {
    const { GET } = await import("@/app/bff/donor/auth/session/route");
    return (await GET()).status;
  }

  it("ends after an hour without use", async () => {
    after(50);
    expect(await donorStatus()).toBe(200);
    after(61);
    expect(await donorStatus()).toBe(401);
    expect(cookieStore.current.values.has(DONOR_ACCESS_TOKEN_COOKIE)).toBe(false);
    expect(cookieStore.current.values.has(DONOR_REFRESH_TOKEN_COOKIE)).toBe(false);
  });

  it("needs its own times, not the staff ones", async () => {
    const value = cookieStore.current.values.get(DONOR_CLOCK) ?? "";
    cookieStore.current.values.delete(DONOR_CLOCK);
    cookieStore.current.values.set(STAFF_CLOCK, value);
    expect(await donorStatus()).toBe(401);
  });
});

describe("times kept in Local Storage are hints only", () => {
  const stored = new Map<string, string>();
  beforeEach(() => {
    stored.clear();
    const storage = {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    };
    vi.stubGlobal("window", { localStorage: storage, sessionStorage: storage });
  });

  it("leaves no sign-in time behind", async () => {
    const { announceSignedIn } = await import("@/components/auth/resume-sign-in");
    announceSignedIn();
    expect(stored.has("ezac_signed_in")).toBe(false);
  });

  it("ignores a last-activity time set in the future, and forgets it at sign-out", async () => {
    const { clearSharedActivity, sharedActivity } = await import("@/lib/auth/idle");
    stored.set("ezac_last_activity", String(Date.now() + 86_400_000));
    expect(sharedActivity(Date.now())).toBe(0);
    stored.set("ezac_last_activity", String(Date.now() - 1000));
    expect(sharedActivity(Date.now())).toBe(Date.now() - 1000);
    clearSharedActivity();
    expect(stored.has("ezac_last_activity")).toBe(false);
  });
});
