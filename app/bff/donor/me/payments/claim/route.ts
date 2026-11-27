import { ApiError } from "@/lib/api/errors";
import { gatewayRequest } from "@/lib/api/gateway";
import { readDonorForm, textField } from "@/lib/account/bff";
import { isPublicId } from "@/lib/account/query";
import { withDonorAccess } from "@/lib/auth/donor-session";

/** The guest token is 32 random bytes in base64url (43 characters); allow some room. */
const PAYMENT_TOKEN = /^[A-Za-z0-9_-]{16,256}$/;

/**
 * Add an earlier guest payment to the donor's account: `{ paymentId,
 * paymentToken }` → POST /api/payments/v1/me/payments/claim. The payment
 * token is the guest X-Payment-Token, the proof that this person made it.
 */
export async function POST(request: Request) {
  return withDonorAccess(async (accessToken) => {
    const body = await readDonorForm(request);
    const paymentId = textField(body, "paymentId", 128).trim();
    const paymentToken = textField(body, "paymentToken", 256).trim();
    if (!isPublicId(paymentId) || !PAYMENT_TOKEN.test(paymentToken)) {
      throw new ApiError("Enter the payment number and its payment key.", 400, [], null, "INVALID_REQUEST");
    }
    return gatewayRequest<unknown>("/api/payments/v1/me/payments/claim", {
      method: "POST",
      body: JSON.stringify({ paymentId, paymentToken }),
      accessToken,
      label: "donor/claim",
    });
  }, "donor/claim");
}
