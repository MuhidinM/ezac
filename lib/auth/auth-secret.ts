import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { logEvent } from "@/lib/api/log";

/** On globalThis because proxy.ts and the staff and donor routes can be separate bundles. */
const shared = globalThis as typeof globalThis & { __ezacAuthSecret?: string };

/**
 * AUTH_DEVICE_SECRET, or a random one for this process. With a random one,
 * every restart and deploy ends all sessions and forgets known browsers.
 */
function secret(): string {
  const configured = process.env.AUTH_DEVICE_SECRET;
  if (configured && configured.length >= 32) return configured;
  if (!shared.__ezacAuthSecret) {
    shared.__ezacAuthSecret = randomBytes(32).toString("hex");
    if (process.env.NODE_ENV === "production") {
      logEvent("warn", "auth_secret_missing", {
        message: "AUTH_DEVICE_SECRET is not set (32 characters or more): every restart signs everyone out",
      });
    }
  }
  return shared.__ezacAuthSecret;
}

/** A signature for a value we hand to the browser and read back later. */
export function signValue(value: string): string {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

export function isSignedValue(value: string, signature: string): boolean {
  const given = Buffer.from(signature);
  const expected = Buffer.from(signValue(value));
  return given.length === expected.length && timingSafeEqual(given, expected);
}
