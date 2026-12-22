import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { cookies } from "next/headers";

import { secureCookies } from "@/lib/auth/secure-cookies";

/**
 * Known browsers. A successful sign-in leaves a signed cookie for that login
 * name; later attempts from the same browser on the same name have their own
 * limit (lib/auth/rate-limit.ts). So someone guessing a person's password from
 * elsewhere, or using up an office's shared address, can't keep that person
 * out. The cookie never signs anyone in, and holds no login name.
 */
const DEVICE_COOKIE = "ezac_device";
const MAX_AGE_SECONDS = 180 * 24 * 60 * 60;
/** Branch PCs are shared: remember the last few people who used this browser. */
const MAX_ACCOUNTS = 5;
const ENTRY = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;

/** On globalThis because the staff and donor routes can be separate bundles. */
const shared = globalThis as typeof globalThis & { __ezacDeviceSecret?: string };

/**
 * AUTH_DEVICE_SECRET, or a random one for this process: known browsers are
 * then forgotten at each restart, and become known again at the next sign-in.
 */
function secret(): string {
  const configured = process.env.AUTH_DEVICE_SECRET;
  if (configured && configured.length >= 32) return configured;
  return (shared.__ezacDeviceSecret ??= randomBytes(32).toString("hex"));
}

function sign(id: string, account: string): string {
  return createHmac("sha256", secret()).update(`${id}|${account}`).digest("base64url");
}

function matches(entry: string, account: string): string | null {
  const [, id, signature] = ENTRY.exec(entry) ?? [];
  if (!id || !signature) return null;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(sign(id, account))) ? id : null;
}

async function entries(): Promise<string[]> {
  const value = (await cookies()).get(DEVICE_COOKIE)?.value ?? "";
  return value.split("~").filter((entry) => ENTRY.test(entry)).slice(0, MAX_ACCOUNTS);
}

/** This browser's id for the login name, or null when it never signed in with it. */
export async function knownDevice(account: string): Promise<string | null> {
  for (const entry of await entries()) {
    const id = matches(entry, account);
    if (id) return id;
  }
  return null;
}

/** Call after a successful sign-in. */
export async function rememberDevice(request: Request, account: string): Promise<void> {
  const others = (await entries()).filter((entry) => !matches(entry, account));
  const id = (await knownDevice(account)) ?? randomBytes(16).toString("base64url");
  const value = [`${id}.${sign(id, account)}`, ...others].slice(0, MAX_ACCOUNTS).join("~");
  (await cookies()).set(DEVICE_COOKIE, value, {
    httpOnly: true,
    sameSite: "strict",
    secure: secureCookies(request.headers.get("x-forwarded-proto"), request.url),
    path: "/bff",
    maxAge: MAX_AGE_SECONDS,
  });
}
