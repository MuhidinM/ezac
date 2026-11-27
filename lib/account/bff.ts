import "server-only";

import type { NextResponse } from "next/server";

import { bffError, bffJson } from "@/lib/api/bff";
import { readBodyCapped } from "@/lib/api/body";
import { ApiError } from "@/lib/api/errors";
import { errorFields, logEvent } from "@/lib/api/log";
import {
  UPSTREAM_MESSAGES,
  isRecord,
  newRequestId,
  readUpstreamJson,
  unreadableAnswer,
  upstreamError,
  upstreamFetch,
} from "@/lib/api/upstream";
import { clientIp, isJsonRequest } from "@/lib/auth/http";
import { AUTH_REQUEST_TIMEOUT_MS } from "@/lib/auth/session";
import { UNKNOWN_IP, donorSmsLimiter } from "@/lib/auth/rate-limit";
import { isLocale } from "@/lib/i18n/config";

/** Donor forms (sign-in, sign-up, claim) are a few hundred bytes. */
export const DONOR_BODY_LIMIT = 16 * 1024;

/** `{ success: false, message, code }`, never cached. */
export function donorError(status: number, code: string, message: string, headers?: Record<string, string>) {
  return bffJson({ success: false, message, code }, { status, headers });
}

/**
 * The JSON body of a donor form, at most 16 KB. Only `application/json` is
 * read: a cross-site <form enctype="text/plain"> can't post it, on top of
 * the Origin check in proxy.ts. Throws ApiError 400, 413 or 415.
 */
export async function readDonorForm(request: Request): Promise<Record<string, unknown>> {
  if (!isJsonRequest(request)) throw new ApiError("Send the form as JSON.", 415, [], null, "UNSUPPORTED_MEDIA_TYPE");
  const bytes = await readBodyCapped(request, DONOR_BODY_LIMIT);
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new ApiError("Invalid request body", 400, [], null, "MALFORMED_REQUEST");
  }
  if (!isRecord(value)) throw new ApiError("Invalid request body", 400, [], null, "MALFORMED_REQUEST");
  return value;
}

export function textField(body: Record<string, unknown>, name: string, max: number): string {
  const value = body[name];
  return typeof value === "string" ? value.slice(0, max + 1) : "";
}

/**
 * SMS-sending calls (sign-up start and resend, reset start and resend) per
 * visitor IP. Null when allowed, else the 429 to send.
 */
export function smsLimitResponse(request: Request): NextResponse | null {
  const ip = clientIp(request);
  if (donorSmsLimiter.allow(ip === UNKNOWN_IP ? null : ip)) return null;
  return donorError(429, "SMS_LIMIT", "Too many codes were requested from here. Wait a few minutes and try again.", {
    "Retry-After": String(15 * 60),
  });
}

export type PublicAnswer = { status: number; data: unknown; message: string | null };

/**
 * POST a JSON body to a public auth-service endpoint (sign-up, password
 * reset) and return the envelope's data. Throws ApiError for an error
 * answer, keeping the service's `code` and `data` (attempts left).
 */
export async function postPublicAuth(
  path: string,
  body: unknown,
  label: string,
  headers: Record<string, string> = {},
): Promise<PublicAnswer> {
  const call = await upstreamFetch(
    path,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    { label, timeoutMs: AUTH_REQUEST_TIMEOUT_MS },
  );
  const parsed = await readUpstreamJson(call);
  const value = parsed.kind === "json" ? parsed.value : null;
  if (!call.response.ok) throw upstreamError(call, value);
  if (parsed.kind === "invalid") throw unreadableAnswer(call);
  if (isRecord(value) && value.success === false) throw upstreamError(call, value, 400);
  return {
    status: call.response.status,
    data: isRecord(value) ? (value.data ?? null) : null,
    message: isRecord(value) && typeof value.message === "string" ? value.message : null,
  };
}

/** The answer for anything a donor auth route throws. */
export function donorFailure(error: unknown, label: string): NextResponse {
  if (error instanceof ApiError) return bffError(error);
  const requestId = newRequestId();
  logEvent("error", "bff_unexpected_error", { label, requestId, ...errorFields(error, { stack: true }) });
  return bffJson({ success: false, message: UPSTREAM_MESSAGES.serverError, requestId }, { status: 500 });
}

/**
 * Accept-Language for the auth service, which writes the SMS in that
 * language (English when it has no text for it). Only the site's own
 * languages are passed on.
 */
export function smsLanguage(body: Record<string, unknown>): Record<string, string> {
  const locale = body.locale;
  return typeof locale === "string" && isLocale(locale) ? { "Accept-Language": locale } : {};
}

/**
 * The pending sign-up or reset as the page needs it: masked phone, expiry
 * and how many attempts and codes are left. Nothing else is passed on.
 */
export function challengeView(data: unknown, idField: "signupId" | "resetId") {
  if (!isRecord(data)) return null;
  const otp = isRecord(data.otp) ? data.otp : {};
  const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
  return {
    id: typeof data[idField] === "string" ? (data[idField] as string) : null,
    phone: typeof data.phone === "string" ? data.phone : null,
    expiresAt: typeof data.expiresAt === "string" ? data.expiresAt : null,
    otpExpiresAt: typeof otp.expiresAt === "string" ? otp.expiresAt : null,
    attemptsLeft: count(otp.attemptsLeft),
    resendsLeft: count(otp.resendsLeft),
  };
}
