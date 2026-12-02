import "server-only";

import { cookies, headers } from "next/headers";

import { bffJson } from "@/lib/api/bff";
import { ApiError } from "@/lib/api/errors";
import {
  readUpstreamJson,
  isRecord,
  unreadableAnswer,
  upstreamError,
  upstreamFetch,
} from "@/lib/api/upstream";
import { secureCookies } from "@/lib/auth/session";
import { createRequestLimiter } from "@/lib/auth/rate-limit";
import {
  LATE_CHECK_MS,
  QR_COOKIE,
  QR_COOKIE_PATH,
  publicQrPayment,
  qrCookieValue,
  readQrCookie,
  type QrPayment,
} from "@/lib/zakat/guest-payment";

export const PAYMENTS_PATH = "/api/payments/v1/zakat-payments";

/** The QR call waits on EthQR, check-payment on the bank: give both longer than the default. */
export const QR_TIMEOUT_MS = 45_000;

/**
 * New QR payments per visitor IP: 10 in 15 minutes, 600 for the whole site.
 * Each one is a live payment order at EthQR.
 */
export const qrCreateLimiter = createRequestLimiter({
  perKey: 10,
  total: 600,
  windowMs: 15 * 60_000,
});

/** "Check payment" and status reads: 40 a minute per IP. */
export const qrCheckLimiter = createRequestLimiter({ perKey: 40, total: 3000 });

async function secure(): Promise<boolean> {
  try {
    return secureCookies((await headers()).get("x-forwarded-proto"));
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

/** Keep the open payment's guest token in an httpOnly cookie until 24 h after the QR expires. */
export async function rememberQrPayment(
  paymentId: string,
  token: string,
  expiresAt: string | null,
) {
  const expires = expiresAt ? Date.parse(expiresAt) : Number.NaN;
  const until =
    (Number.isFinite(expires) ? expires : Date.now() + 30 * 60_000) +
    LATE_CHECK_MS;
  const maxAge = Math.max(
    60,
    Math.min(Math.floor((until - Date.now()) / 1000), 2 * 24 * 60 * 60),
  );
  (await cookies()).set(QR_COOKIE, qrCookieValue(paymentId, token), {
    httpOnly: true,
    sameSite: "strict",
    secure: await secure(),
    path: QR_COOKIE_PATH,
    maxAge,
  });
}

export async function forgetQrPayment() {
  (await cookies()).delete({ name: QR_COOKIE, path: QR_COOKIE_PATH });
}

export async function currentQrPayment() {
  return readQrCookie((await cookies()).get(QR_COOKIE)?.value);
}

/**
 * Call payment-service and return the envelope's data. Throws ApiError with
 * the service's message for a 4xx, a fixed one for a 5xx or no answer.
 */
export async function paymentsCall(
  path: string,
  init: { method: "GET" | "POST"; body?: unknown; token?: string },
  label: string,
): Promise<unknown> {
  const requestHeaders: Record<string, string> = {};
  if (init.body !== undefined)
    requestHeaders["Content-Type"] = "application/json";
  if (init.token) requestHeaders["X-Payment-Token"] = init.token;
  const call = await upstreamFetch(
    `${PAYMENTS_PATH}${path}`,
    {
      method: init.method,
      headers: requestHeaders,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    },
    { label, timeoutMs: QR_TIMEOUT_MS },
  );
  const parsed = await readUpstreamJson(call);
  const value = parsed.kind === "json" ? parsed.value : null;
  if (!call.response.ok) throw upstreamError(call, value);
  if (parsed.kind === "invalid") throw unreadableAnswer(call);
  if (isRecord(value) && value.success === false)
    throw upstreamError(call, value, 400);
  return isRecord(value) && "data" in value ? value.data : value;
}

/** A payment answer as the page sees it, or 502 when it can't be read. */
export function paymentAnswer(
  data: unknown,
  extra: Record<string, unknown> = {},
) {
  const payment = publicQrPayment(data);
  if (!payment) {
    throw new ApiError(
      "Couldn't read the payment. Try again in a moment.",
      502,
      [],
      null,
      "UNREADABLE_PAYMENT",
    );
  }
  return bffJson({
    success: true,
    data: { ...payment, ...extra } satisfies QrPayment &
      Record<string, unknown>,
  });
}

export function qrError(
  status: number,
  code: string,
  message: string,
  extraHeaders?: Record<string, string>,
) {
  return bffJson(
    { success: false, message, code },
    { status, headers: extraHeaders },
  );
}
