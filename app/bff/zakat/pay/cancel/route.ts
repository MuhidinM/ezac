import { donorFailure } from "@/lib/account/bff";
import { bffJson } from "@/lib/api/bff";
import { ApiError } from "@/lib/api/errors";
import { logEvent } from "@/lib/api/log";
import {
  currentQrPayment,
  forgetQrPayment,
  paymentsCall,
} from "@/lib/zakat/guest-payment-server";

/**
 * Drop the open QR before making a new one: POST …/{id}/cancel, then forget
 * the cookie. A payment the bank already took can't be cancelled; the
 * service refuses that, and the page then checks it instead.
 */
export async function POST() {
  try {
    const open = await currentQrPayment();
    if (!open) return bffJson({ success: true, data: null });
    try {
      await paymentsCall(
        `/${encodeURIComponent(open.paymentId)}/cancel`,
        { method: "POST", token: open.token },
        "zakat/pay-cancel",
      );
    } catch (error) {
      // 409: already paid or final. Keep the cookie so "Check payment" still works.
      if (error instanceof ApiError && error.status === 409) throw error;
      logEvent("warn", "zakat_qr_cancel_failed", {
        paymentId: open.paymentId,
        status: error instanceof ApiError ? error.status : null,
      });
    }
    await forgetQrPayment();
    return bffJson({ success: true, data: null });
  } catch (error) {
    return donorFailure(error, "zakat/pay-cancel");
  }
}
