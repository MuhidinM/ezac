import { donorFailure, readDonorForm, textField } from "@/lib/account/bff";
import { isRecord } from "@/lib/api/upstream";
import { clientIp } from "@/lib/auth/http";
import { UNKNOWN_IP } from "@/lib/auth/rate-limit";
import {
  isValidEthiopianPhone,
  normalizePhoneToE164,
} from "@/lib/registration/phone";
import {
  GUEST_TOKEN,
  isCauseId,
  isGivingKind,
  isIdempotencyKey,
  checkPayAmount,
  publicQrPayment,
} from "@/lib/zakat/guest-payment";
import {
  currentQrPayment,
  forgetQrPayment,
  paymentAnswer,
  paymentsCall,
  qrCheckLimiter,
  qrCreateLimiter,
  qrError,
  rememberQrPayment,
} from "@/lib/zakat/guest-payment-server";

/**
 * Start a guest payment by QR: `{ amountEtb, purpose?, causeId?, fullName,
 * phone?, idempotencyKey }` → POST /api/payments/v1/zakat-payments (method
 * ethqr). `purpose` is "zakat" (default) or "sadaqah"; no cause is the
 * general fund. The amount is checked here again, whatever the page sent.
 * The guest token goes into an httpOnly cookie, never to the page.
 */
export async function POST(request: Request) {
  try {
    const body = await readDonorForm(request);
    const amount = checkPayAmount(body.amountEtb);
    const fullName = textField(body, "fullName", 160)
      .trim()
      .replace(/\s+/g, " ");
    const phoneText = textField(body, "phone", 32).trim();
    const idempotencyKey = body.idempotencyKey;
    const purpose = body.purpose === undefined ? "zakat" : body.purpose;
    const causeId = body.causeId === undefined || body.causeId === "" ? null : body.causeId;

    // Our own codes, so the page never mistakes one of payment-service's for these.
    if (!amount.ok) {
      const refused = {
        small: ["AMOUNT_TOO_SMALL", "Enter an amount of at least ETB 1."],
        large: ["AMOUNT_TOO_LARGE", "The most one QR can be for is ETB 1,000,000,000."],
        invalid: ["AMOUNT_INVALID", "Enter the amount as a number, for example 1500 or 1500.50."],
      }[amount.problem];
      return qrError(400, refused[0], refused[1]);
    }
    const amountEtb = amount.amount;
    if (fullName.length < 2 || fullName.length > 160) {
      return qrError(
        400,
        "INVALID_NAME",
        "Enter your full name (2 to 160 characters).",
      );
    }
    if (phoneText && !isValidEthiopianPhone(phoneText)) {
      return qrError(
        400,
        "INVALID_PHONE",
        "Enter an Ethiopian mobile number, or leave it empty.",
      );
    }
    if (!isGivingKind(purpose) || (causeId !== null && !isCauseId(causeId))) {
      return qrError(400, "INVALID_REQUEST", "Reload the page and try again.");
    }
    if (!isIdempotencyKey(idempotencyKey))
      return qrError(400, "INVALID_REQUEST", "Reload the page and try again.");

    const ip = clientIp(request);
    if (!qrCreateLimiter.allow(ip === UNKNOWN_IP ? null : ip)) {
      return qrError(
        429,
        "QR_LIMIT",
        "Too many QR codes were made from here. Wait a few minutes and try again.",
        {
          "Retry-After": String(15 * 60),
        },
      );
    }

    const data = await paymentsCall(
      "",
      {
        method: "POST",
        body: {
          purpose,
          // The guide: zakatType for zakat only.
          ...(purpose === "zakat" ? { zakatType: "general" } : {}),
          amountEtb,
          methodCode: "ethqr",
          ...(causeId ? { causeId } : {}),
          payer: {
            fullName,
            // The guide's form: digits only, 2519…
            ...(phoneText
              ? { phone: normalizePhoneToE164(phoneText).replace(/^\+/, "") }
              : {}),
            anonymous: false,
          },
          idempotencyKey,
        },
      },
      "zakat/pay-create",
    );

    const payment = publicQrPayment(data);
    const token = isRecord(data) ? data.guestToken : null;
    if (payment && typeof token === "string" && GUEST_TOKEN.test(token)) {
      await rememberQrPayment(payment.paymentId, token, payment.expiresAt);
    }
    return paymentAnswer(data);
  } catch (error) {
    return donorFailure(error, "zakat/pay-create");
  }
}

/** The open payment kept in this browser's cookie, so a reload shows the same QR. 204 when there is none. */
export async function GET(request: Request) {
  try {
    const open = await currentQrPayment();
    if (!open)
      return new Response(null, {
        status: 204,
        headers: { "Cache-Control": "private, no-store" },
      });
    const ip = clientIp(request);
    if (!qrCheckLimiter.allow(ip === UNKNOWN_IP ? null : ip)) {
      return qrError(
        429,
        "CHECK_LIMIT",
        "Too many checks. Wait a minute and try again.",
        { "Retry-After": "60" },
      );
    }
    const data = await paymentsCall(
      `/${encodeURIComponent(open.paymentId)}`,
      { method: "GET", token: open.token },
      "zakat/pay-get",
    );
    const payment = publicQrPayment(data);
    if (
      payment &&
      (payment.status === "failed" || payment.status === "cancelled")
    )
      await forgetQrPayment();
    return paymentAnswer(
      data,
      payment?.status === "succeeded"
        ? { claim: { paymentId: open.paymentId, paymentToken: open.token } }
        : {},
    );
  } catch (error) {
    return donorFailure(error, "zakat/pay-get");
  }
}
