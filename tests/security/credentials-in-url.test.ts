import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

import { proxy } from "@/proxy";

vi.mock("server-only", () => ({}));

/**
 * INSA finding 1 (21 December 2026): a form sent before the page's scripts
 * have loaded goes out natively, and without a method that is a GET with
 * every field in the address.
 */

const ROOT = join(__dirname, "../..");

function tsxFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".tsx"))
    .map((name) => join(dir, name));
}

/** Every `<form …>` a component handles in script, up to the end of its onSubmit attribute. */
function scriptedForms(source: string): string[] {
  return [...source.matchAll(/<form\s[^<]*?onSubmit=\{[^}]*\}[^<]*?>/g)].map((match) => match[0]);
}

function run(path: string, method = "GET") {
  return proxy(new NextRequest(`https://ezac.example${path}`, { method, headers: { host: "ezac.example" } }));
}

describe("forms", () => {
  it("never fall back to GET: every form but a search has method=\"post\"", () => {
    const forms = [...tsxFiles("app"), ...tsxFiles("components")].flatMap((file) =>
      scriptedForms(readFileSync(join(ROOT, file), "utf8")).map((tag) => ({ file, tag })),
    );
    expect(forms.length).toBeGreaterThan(40);
    const unsafe = forms.filter(({ tag }) => !/method="post"/.test(tag) && !/role="search"/.test(tag));
    expect(unsafe.map(({ file }) => file)).toEqual([]);
  });
});

describe("the server refuses credentials in the address", () => {
  it.each(["password", "currentPassword", "newPassword", "confirmNewPassword", "otp", "paymentToken", "PASSWORD"])(
    "answers 400 to a /bff call with %s in the query, whatever the method",
    async (name) => {
      expect(run(`/bff/auth/login?${name}=secret`).status).toBe(400);
      expect(run(`/bff/auth/login?${name}=secret`, "POST").status).toBe(400);
    },
  );

  it("sends a page address with a password in it to the same page without it, keeping the rest", () => {
    const response = run("/login?redirect=%2Fdashboard%2Fpool&username=amina&password=secret");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://ezac.example/login?redirect=%2Fdashboard%2Fpool");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("answers a form posted natively to a page by showing the page again", () => {
    const response = run("/login?redirect=%2Fdashboard", "POST");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://ezac.example/login?redirect=%2Fdashboard");
    expect(run("/am/account/sign-in", "POST").status).toBe(303);
  });

  it("leaves ordinary addresses alone, including the page's own notices", () => {
    expect(run("/login?passwordChanged=1").status).toBe(200);
    expect(run("/bff/backoffice/admin/branches?search=password").status).toBe(200);
  });
});
