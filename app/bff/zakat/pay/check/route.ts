import { donorFailure } from "@/lib/account/bff";
import { clientIp } from "@/lib/auth/http";
import { UNKNOWN_IP } from "@/lib/auth/rate-limit";
import { publicQrPayment } from "@/lib/zakat/guest-payment";
import {
  currentQrPayment,
  forgetQrPayment,
  paymentAnswer,
  paymentsCall,
  qrCheckLimiter,
  qrError,
} from "@/lib/zakat/guest-payment-server";

/**
 * "I have paid": POST …/zakat-payments/{id}/check-payment for the payment in
 * this browser's cookie; payment-service asks the bank. Once paid, the answer
 * carries the claim code (payment id and guest token) so the donor can add
 * the payment to an account later.
 */
export async function POST(request: Request) {
  try {
    const open = await currentQrPayment();
    if (!open)
      return qrError(
        404,
        "NO_PAYMENT",
        "This payment isn't open in this browser any more. Make a new QR.",
      );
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
      `/${encodeURIComponent(open.paymentId)}/check-payment`,
      { method: "POST", token: open.token },
      "zakat/pay-check",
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
    return donorFailure(error, "zakat/pay-check");
  }
}
