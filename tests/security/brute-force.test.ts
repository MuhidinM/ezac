import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST as staffLogin } from "@/app/bff/auth/login/route";
import { POST as donorSignIn } from "@/app/bff/donor/auth/sign-in/route";
import { POST as donorReset } from "@/app/bff/donor/auth/password-reset/[resetId]/confirm/route";
import { passwordAcceptable } from "@/lib/account/password";
import { staffPasswordProblems } from "@/lib/auth/password-policy";
import { isCommonPassword } from "@/lib/registration/common-password";

import { accessToken, fakeCookies, jsonResponse, type FakeCookieStore } from "../platform/fixtures/tokens";

/** INSA finding 3 (21 December 2026): guesses spread over many addresses were not limited. */

vi.mock("server-only", () => ({}));

const cookieStore: { current: FakeCookieStore } = { current: fakeCookies() };
vi.mock("next/headers", () => ({ cookies: async () => cookieStore.current, headers: async () => new Headers() }));

const MINUTE = 60_000;
const RIGHT = "Mock#Gate77";
const API_BASE_URL = process.env.API_BASE_URL;
let gatewayLogins = 0;
let logged: string[] = [];

beforeEach(() => {
  process.env.API_BASE_URL = "https://gateway.test";
  vi.useFakeTimers({ toFake: ["Date"] });
  // Far enough apart that no test sees another's counts.
  vi.setSystemTime(Date.now() + 48 * 60 * MINUTE);
  cookieStore.current = fakeCookies();
  gatewayLogins = 0;
  logged = [];
  vi.spyOn(console, "warn").mockImplementation((line) => void logged.push(String(line)));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    const path = new URL(String(url)).pathname;
    if (path !== "/api/auth/v1/login") return jsonResponse({ success: true, data: null });
    gatewayLogins += 1;
    const { username, password } = JSON.parse(String(init.body)) as { username: string; password: string };
    if (password !== RIGHT) return jsonResponse({ success: false, message: "bad credentials" }, 401);
    const token = accessToken([username.startsWith("+") ? "DONOR" : "ADMIN"]);
    return jsonResponse({ success: true, data: { accessToken: token, refreshToken: "r", expiresIn: 300 } });
  });
});

afterEach(() => {
  if (API_BASE_URL === undefined) delete process.env.API_BASE_URL;
  else process.env.API_BASE_URL = API_BASE_URL;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function post(url: string, ip: string, body: unknown) {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Real-IP": ip },
    body: JSON.stringify(body),
  });
}
const staff = async (ip: string, username: string, password = "wrong") =>
  (await staffLogin(post("https://ezac.example/bff/auth/login", ip, { username, password }))).status;
const donor = async (ip: string, phone: string, password = "wrong") =>
  (await donorSignIn(post("https://ezac.example/bff/donor/auth/sign-in", ip, { phone, password }))).status;

describe("one account, many addresses", () => {
  it("stops after 10 wrong passwords in an hour, wherever they come from", async () => {
    for (let n = 0; n < 10; n++) expect(await staff(`198.51.100.${n}`, "amina")).toBe(401);
    expect(await staff("198.51.100.99", "amina")).toBe(429);
    expect(gatewayLogins).toBe(10);
  });

  it("opens again by itself after an hour", async () => {
    for (let n = 0; n < 10; n++) await staff(`198.51.100.${n}`, "bekele");
    vi.setSystemTime(Date.now() + 61 * MINUTE);
    expect(await staff("198.51.100.99", "bekele", RIGHT)).toBe(200);
  });

  it("counts the staff and donor pages together: both reach the same accounts", async () => {
    for (let n = 0; n < 5; n++) await staff(`198.51.100.${n}`, "0911000101");
    for (let n = 5; n < 10; n++) await donor(`198.51.100.${n}`, "+251911000101");
    expect(await donor("198.51.100.99", "0911000101")).toBe(429);
    expect(await staff("198.51.100.98", "+251911000101")).toBe(429);
  });
});

describe("the real user during an attack", () => {
  it("can still sign in from a browser that signed in to this account before", async () => {
    expect(await staff("203.0.113.1", "chaltu", RIGHT)).toBe(200);
    const known = cookieStore.current;
    cookieStore.current = fakeCookies();
    for (let n = 0; n < 10; n++) await staff(`198.51.100.${n}`, "chaltu");
    expect(await staff("203.0.113.1", "chaltu", RIGHT)).toBe(429);
    cookieStore.current = known;
    expect(await staff("203.0.113.1", "chaltu", RIGHT)).toBe(200);
  });

  it("isn't locked out by a colleague on the same address who used up its limit", async () => {
    expect(await staff("203.0.113.2", "dawit", RIGHT)).toBe(200);
    const known = cookieStore.current;
    cookieStore.current = fakeCookies();
    for (let n = 0; n < 30; n++) await staff("203.0.113.2", `guess-${n}`);
    expect(await staff("203.0.113.2", "someone")).toBe(429);
    cookieStore.current = known;
    expect(await staff("203.0.113.2", "dawit", RIGHT)).toBe(200);
  });

  it("limits a known browser too, and doesn't trust it for other accounts or a changed cookie", async () => {
    await staff("203.0.113.3", "eleni", RIGHT);
    for (let n = 0; n < 5; n++) expect(await staff(`198.51.100.${n}`, "eleni")).toBe(401);
    expect(await staff("198.51.100.77", "eleni")).toBe(429);

    for (let n = 0; n < 10; n++) await staff(`198.51.100.${n}`, "fatuma");
    expect(await staff("198.51.100.78", "fatuma", RIGHT)).toBe(429);

    const [name, value] = [...cookieStore.current.values].find(([key]) => key.includes("device"))!;
    cookieStore.current = fakeCookies({ [name]: `${value.slice(0, -2)}xx` });
    for (let n = 0; n < 10; n++) await staff(`198.51.101.${n}`, "eleni");
    expect(await staff("198.51.100.79", "eleni", RIGHT)).toBe(429);
  });

  it("keeps the device cookie away from scripts, with no account name in it", async () => {
    await staff("203.0.113.4", "genet", RIGHT);
    const [name, value] = [...cookieStore.current.values].find(([key]) => key.includes("device"))!;
    expect(value).not.toContain("genet");
    expect(cookieStore.current.options.get(name)).toMatchObject({ httpOnly: true, sameSite: "strict", path: "/bff" });
  });
});

describe("one address", () => {
  it("waits longer each time the limit is reached: 15, 30, then 60 minutes at most", async () => {
    const waits: number[] = [];
    for (let round = 0; round < 4; round++) {
      for (let n = 0; n < 30; n++) await staff("192.0.2.1", `spray-${round}-${n}`);
      const refused = await staffLogin(post("https://ezac.example/bff/auth/login", "192.0.2.1", { username: "x", password: "y" }));
      const seconds = Number(refused.headers.get("Retry-After"));
      waits.push(seconds / 60);
      vi.setSystemTime(Date.now() + seconds * 1000);
    }
    expect(waits).toEqual([15, 30, 60, 60]);
  });

  it("treats an IPv6 /64 as one address: one customer has all of it", async () => {
    for (let n = 0; n < 30; n++) await staff(`2001:db8:1:2:${n + 1}::${n + 1}`, `v6-${n}`);
    expect(await staff("2001:db8:1:2:ffff::1", "v6-next")).toBe(429);
    expect(await staff("2001:db8:1:3::1", "v6-next")).toBe(401);
  });
});

describe("spraying from many addresses over many accounts", () => {
  it("is logged once when the whole site passes 100 failures in 15 minutes", async () => {
    for (let n = 0; n < 120; n++) await staff(`100.64.${n}.1`, `wide-${n}`);
    expect(logged.filter((line) => line.includes("login_attack_suspected"))).toHaveLength(1);
  });
});

describe("common passwords", () => {
  it.each(["Password123!", "P@ssw0rd2026", "Ezac@12345", "Welcome#2026", "Admin@1234", "Qwerty123!@", "Ethiopia@2026", "Zakat#12345", "Aa123456789!", "Aaaaaaaa1!"])(
    "refuses %s, which meets every other rule",
    (password) => {
      expect(isCommonPassword(password)).toBe(true);
      expect(staffPasswordProblems("Old#Secret99", password, password).join()).toMatch(/too common/);
      expect(passwordAcceptable(password)).toBe(false);
    },
  );

  it.each(["Example#Pass1", "Mock#Gate77", "Injera&Coffee4", "Tr0ub4dor&River", "Password-Lantern-Goat7"])("accepts %s", (password) => {
    expect(isCommonPassword(password)).toBe(false);
  });

  it("is checked by the server on a donor reset, before the gateway is asked", async () => {
    const response = await donorReset(post("https://ezac.example/x", "192.0.2.9", { code: "123456", newPassword: "Password123!" }), {
      params: Promise.resolve({ resetId: "pr_1" }),
    });
    expect(response.status).toBe(400);
    expect(((await response.json()) as { code: string }).code).toBe("WEAK_PASSWORD");
  });
});
