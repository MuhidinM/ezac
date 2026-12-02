/**
 * Paying Zakat by QR on the website, as the citizen app does
 * (QR_PAYMENT_GUIDE.md): POST /api/payments/v1/zakat-payments makes the
 * payment and its EthQR string, POST …/{id}/check-payment asks the bank.
 * Shared by the pay page and the /bff/zakat/pay routes, so both apply the
 * same checks; the BFF never trusts what the page sends.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Lowest and highest amount the website starts a QR for. payment-service has its own limits. */
export const MIN_PAY_ETB = 1;
export const MAX_PAY_ETB = 1_000_000_000;

/** The QR is valid for about 30 minutes; a late payment is still confirmed for 24 hours after. */
export const LATE_CHECK_MS = 24 * 60 * 60_000;

export type AmountCheck = { ok: true; amount: number } | { ok: false; problem: "invalid" | "small" | "large" };

/**
 * An amount in ETB: a number with at most 2 decimals, between MIN and MAX.
 * Accepts a number or text such as "1234.5", "1,234.50" or "1 234".
 */
export function checkPayAmount(value: unknown): AmountCheck {
  let text: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false, problem: "invalid" };
    text = String(value);
  } else if (typeof value === "string") {
    text = value.trim().replace(/[,\s]/g, "");
  } else {
    return { ok: false, problem: "invalid" };
  }
  if (!/^\d{1,15}(\.\d{1,2})?$/.test(text)) return { ok: false, problem: "invalid" };
  const amount = Math.round(Number(text) * 100) / 100;
  if (amount < MIN_PAY_ETB) return { ok: false, problem: "small" };
  if (amount > MAX_PAY_ETB) return { ok: false, problem: "large" };
  return { ok: true, amount };
}

/** checkPayAmount's amount, or null. */
export function parsePayAmount(value: unknown): number | null {
  const result = checkPayAmount(value);
  return result.ok ? result.amount : null;
}

/**
 * The amount the calculator hands to the pay page: what it showed, rounded
 * to whole birr as it displays it. Null when nothing payable in money is due.
 */
export function calculatorPayAmount(totalEtbDue: number | null): number | null {
  if (totalEtbDue === null || !Number.isFinite(totalEtbDue)) return null;
  const rounded = Math.round(totalEtbDue);
  return rounded >= MIN_PAY_ETB && rounded <= MAX_PAY_ETB ? rounded : null;
}

/** What is being given: payment-service's `purpose`. Zakat al-Fitr and Waqf are paid in the app for now. */
export const GIVING_KINDS = ["zakat", "sadaqah"] as const;
export type GivingKind = (typeof GIVING_KINDS)[number];

export function isGivingKind(value: unknown): value is GivingKind {
  return typeof value === "string" && (GIVING_KINDS as readonly string[]).includes(value);
}

/** A cause id as zakat-engine issues them (UUIDs, slugs, "general"). */
const CAUSE_ID = /^[A-Za-z0-9_-]{1,64}$/;

export function isCauseId(value: unknown): value is string {
  return typeof value === "string" && CAUSE_ID.test(value);
}

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isIdempotencyKey(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

export type QrPaymentStatus =
  "pending" | "succeeded" | "expired" | "failed" | "cancelled";

const STATUSES: Record<string, QrPaymentStatus> = {
  pending: "pending",
  awaiting_payment: "pending",
  awaiting_confirmation: "pending",
  processing: "pending",
  awaiting_approval: "pending",
  succeeded: "succeeded",
  paid: "succeeded",
  expired: "expired",
  failed: "failed",
  cancelled: "cancelled",
  canceled: "cancelled",
  voided: "failed",
};

/** payment-service status in either spelling ("pending", "AWAITING_PAYMENT"), or null when unknown. */
export function qrStatus(value: unknown): QrPaymentStatus | null {
  return typeof value === "string"
    ? (STATUSES[value.toLowerCase()] ?? null)
    : null;
}

/** What the page gets about a QR payment. The guest token is never in it. */
export type QrPayment = {
  paymentId: string;
  status: QrPaymentStatus;
  amountEtb: number | null;
  /** The EthQR string, drawn exactly as received. */
  qrPayload: string | null;
  /** PNG, only when there is no payload. */
  qrImageBase64: string | null;
  expiresAt: string | null;
  certificateId: string | null;
};

const PAYMENT_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const QR_PAYLOAD = /^[\x20-\x7E]{20,1024}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_IMAGE_CHARS = 512 * 1024;

export function isPaymentId(value: unknown): value is string {
  return typeof value === "string" && PAYMENT_ID.test(value);
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (
    typeof value === "string" &&
    value.trim() &&
    Number.isFinite(Number(value))
  )
    return Number(value);
  return null;
}

function isoDate(value: unknown): string | null {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value
    : null;
}

/**
 * The fields the page needs from a create, get or check-payment answer; the
 * rest (payer, accounts, the guest token) is dropped. Null when it has no
 * payment id or status we know.
 */
export function publicQrPayment(data: unknown): QrPayment | null {
  if (!isRecord(data)) return null;
  const paymentId = data.paymentId;
  const status = qrStatus(data.status);
  if (!isPaymentId(paymentId) || !status) return null;
  const qr = isRecord(data.qr) ? data.qr : {};
  const payload = text(qr.payload) ?? text(data.qrPayload);
  const image = text(qr.imageBase64) ?? text(data.qrImageBase64);
  return {
    paymentId,
    status,
    amountEtb: number(data.amountEtb),
    qrPayload: payload && QR_PAYLOAD.test(payload) ? payload : null,
    qrImageBase64:
      image && image.length <= MAX_IMAGE_CHARS && BASE64.test(image)
        ? image
        : null,
    expiresAt: isoDate(qr.expiresAt) ?? isoDate(data.expiresAt),
    certificateId: text(data.certificateId),
  };
}

/** The guest token handed out once at create; payment-service makes 43-character base64url tokens. */
export const GUEST_TOKEN = /^[A-Za-z0-9_-]{16,256}$/;

/**
 * The httpOnly cookie that keeps the open payment's id and guest token, so
 * the token never reaches page script or a URL. One open payment at a time.
 */
export const QR_COOKIE = "ezac_zakat_qr";
export const QR_COOKIE_PATH = "/bff/zakat/pay";

export function qrCookieValue(paymentId: string, token: string): string {
  return `${paymentId}~${token}`;
}

export function readQrCookie(
  value: string | undefined,
): { paymentId: string; token: string } | null {
  if (!value) return null;
  const [paymentId, token, ...rest] = value.split("~");
  if (
    rest.length ||
    !isPaymentId(paymentId) ||
    !token ||
    !GUEST_TOKEN.test(token)
  )
    return null;
  return { paymentId, token };
}
