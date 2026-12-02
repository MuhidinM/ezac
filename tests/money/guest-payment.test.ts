import { describe, expect, it } from "vitest";

import {
  calculatorPayAmount,
  checkPayAmount,
  isCauseId,
  isGivingKind,
  isIdempotencyKey,
  parsePayAmount,
  publicQrPayment,
  qrCookieValue,
  qrStatus,
  readQrCookie,
} from "@/lib/zakat/guest-payment";

const PAYLOAD = "00020101021226330014et.ethswitch.www0111640454000005204829953032305405100.05802ET6304ABCD";

describe("parsePayAmount", () => {
  it("accepts whole birr and up to 2 decimals, as number or text", () => {
    expect(parsePayAmount(1234)).toBe(1234);
    expect(parsePayAmount("1234.5")).toBe(1234.5);
    expect(parsePayAmount("1,234.50")).toBe(1234.5);
    expect(parsePayAmount(" 10 ")).toBe(10);
  });

  it("refuses anything else", () => {
    for (const value of [0, 0.5, -5, "abc", "1.234", "1e3", "", null, undefined, Number.NaN, Infinity, "1000000001", {}]) {
      expect(parsePayAmount(value)).toBeNull();
    }
  });
});

describe("calculatorPayAmount", () => {
  it("pays the whole-birr amount the calculator shows", () => {
    expect(calculatorPayAmount(1234.4)).toBe(1234);
    expect(calculatorPayAmount(1234.5)).toBe(1235);
  });

  it("is null when nothing payable is due", () => {
    expect(calculatorPayAmount(null)).toBeNull();
    expect(calculatorPayAmount(0)).toBeNull();
    expect(calculatorPayAmount(0.4)).toBeNull();
  });
});

describe("isIdempotencyKey", () => {
  it("wants a UUID", () => {
    expect(isIdempotencyKey("3b241101-e2bb-4255-8caf-4136c566a962")).toBe(true);
    expect(isIdempotencyKey("not-a-key")).toBe(false);
    expect(isIdempotencyKey(42)).toBe(false);
  });
});

describe("qrStatus", () => {
  it("reads both spellings payment-service uses", () => {
    expect(qrStatus("pending")).toBe("pending");
    expect(qrStatus("AWAITING_PAYMENT")).toBe("pending");
    expect(qrStatus("SUCCEEDED")).toBe("succeeded");
    expect(qrStatus("expired")).toBe("expired");
    expect(qrStatus("VOIDED")).toBe("failed");
    expect(qrStatus("whatever")).toBeNull();
  });
});

describe("publicQrPayment", () => {
  const created = {
    paymentId: "zp_abc123",
    status: "pending",
    step: "scan_qr",
    amountEtb: 1500,
    qr: { payload: PAYLOAD, imageBase64: "iVBORw0KGgo=", expiresAt: "2026-12-02T10:30:00Z" },
    expiresAt: "2026-12-02T10:30:00Z",
    guestToken: "secret-guest-token-0123456789",
    payer: { fullName: "Abebe Kebede", phone: "251911223344" },
  };

  it("keeps what the page needs and drops the guest token and payer", () => {
    const payment = publicQrPayment(created);
    expect(payment).toEqual({
      paymentId: "zp_abc123",
      status: "pending",
      amountEtb: 1500,
      qrPayload: PAYLOAD,
      qrImageBase64: "iVBORw0KGgo=",
      expiresAt: "2026-12-02T10:30:00Z",
      certificateId: null,
    });
    expect(JSON.stringify(payment)).not.toContain("secret-guest-token");
    expect(JSON.stringify(payment)).not.toContain("Abebe");
  });

  it("reads a later get or check answer with flat fields", () => {
    expect(
      publicQrPayment({ paymentId: "zp_abc123", status: "SUCCEEDED", amountEtb: "1500.00", certificateId: "ZC-2026-000007" }),
    ).toMatchObject({ status: "succeeded", amountEtb: 1500, certificateId: "ZC-2026-000007", qrPayload: null });
  });

  it("drops a payload or image that isn't one", () => {
    const payment = publicQrPayment({ ...created, qr: { payload: "<script>", imageBase64: "not base64!" } });
    expect(payment?.qrPayload).toBeNull();
    expect(payment?.qrImageBase64).toBeNull();
  });

  it("is null without a payment id or a known status", () => {
    expect(publicQrPayment({ status: "pending" })).toBeNull();
    expect(publicQrPayment({ paymentId: "zp_1", status: "odd" })).toBeNull();
    expect(publicQrPayment(null)).toBeNull();
  });
});

describe("QR cookie", () => {
  it("round-trips the payment id and token", () => {
    const value = qrCookieValue("zp_abc123", "AbCdEfGhIjKlMnOpQrStUv_-0123456789");
    expect(readQrCookie(value)).toEqual({ paymentId: "zp_abc123", token: "AbCdEfGhIjKlMnOpQrStUv_-0123456789" });
  });

  it("ignores a tampered value", () => {
    expect(readQrCookie(undefined)).toBeNull();
    expect(readQrCookie("zp_1~short")).toBeNull();
    expect(readQrCookie("zp_1~AbCdEfGhIjKlMnOpQr~extra")).toBeNull();
    expect(readQrCookie("bad id~AbCdEfGhIjKlMnOpQrStUv")).toBeNull();
  });
});

describe("isGivingKind and isCauseId", () => {
  it("allows Zakat and Sadaqah only", () => {
    expect(isGivingKind("zakat")).toBe(true);
    expect(isGivingKind("sadaqah")).toBe(true);
    expect(isGivingKind("waqf")).toBe(false);
    expect(isGivingKind(undefined)).toBe(false);
  });

  it("allows cause ids as zakat-engine issues them", () => {
    expect(isCauseId("3b241101-e2bb-4255-8caf-4136c566a962")).toBe(true);
    expect(isCauseId("general")).toBe(true);
    expect(isCauseId("../admin")).toBe(false);
    expect(isCauseId("")).toBe(false);
  });
});

describe("checkPayAmount", () => {
  it("says why an amount is refused", () => {
    expect(checkPayAmount("0.5")).toEqual({ ok: false, problem: "small" });
    expect(checkPayAmount("2000000000")).toEqual({ ok: false, problem: "large" });
    expect(checkPayAmount("12abc")).toEqual({ ok: false, problem: "invalid" });
  });

  it("takes large gifts and space separators", () => {
    expect(checkPayAmount("250,000,000")).toEqual({ ok: true, amount: 250_000_000 });
    expect(checkPayAmount("1 500 000")).toEqual({ ok: true, amount: 1_500_000 });
  });
});
