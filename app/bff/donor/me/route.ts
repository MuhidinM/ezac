import { ApiError } from "@/lib/api/errors";
import { gatewayRequest } from "@/lib/api/gateway";
import { donorError, readDonorForm, textField } from "@/lib/account/bff";
import { authorizeDonor, clearDonorCookies, withDonorAccess } from "@/lib/auth/donor-session";
import { clientIp } from "@/lib/auth/http";
import { decodeJwtPayload } from "@/lib/auth/jwt";
import { type AttemptOutcome, donorPasswordLimiter, tooManyAttemptsMessage } from "@/lib/auth/rate-limit";

/**
 * Delete the donor account: `{ password }` → DELETE /api/auth/v1/me. The
 * account is disabled and signed out at once, its payments are unlinked,
 * and it is deleted after 30 days; the answer says when (`deletesAt`).
 * Wrong passwords are limited like sign-in.
 */
export async function DELETE(request: Request) {
  // Who is asking, for the wrong-password limit (the token is checked again below).
  const auth = await authorizeDonor();
  if (!auth.ok) return auth.response;
  const account = decodeJwtPayload(auth.accessToken)?.sub ?? "unknown";

  const attempt = donorPasswordLimiter.begin(clientIp(request), `delete:${account}`);
  if (attempt.retryAfter > 0) {
    return donorError(429, "TOO_MANY_ATTEMPTS", tooManyAttemptsMessage(attempt.retryAfter, "wrong passwords"), {
      "Retry-After": String(attempt.retryAfter),
    });
  }
  const outcome: { value: AttemptOutcome } = { value: "neutral" };
  try {
    const response = await withDonorAccess(async (accessToken) => {
      const body = await readDonorForm(request);
      const password = textField(body, "password", 128);
      if (!password || password.length > 128) {
        throw new ApiError("Enter your password.", 400, [], null, "VALIDATION_FAILED");
      }
      try {
        const result = await gatewayRequest<unknown>("/api/auth/v1/me", {
          method: "DELETE",
          body: JSON.stringify({ password }),
          accessToken,
          label: "donor/delete",
        });
        outcome.value = "success";
        return result;
      } catch (error) {
        if (error instanceof ApiError && error.code === "CURRENT_PASSWORD_INVALID") outcome.value = "failure";
        throw error;
      }
    }, "donor/delete");
    // The account is signed out upstream; drop the cookies here too.
    if (response.ok) await clearDonorCookies();
    return response;
  } finally {
    attempt.finish(outcome.value);
  }
}
