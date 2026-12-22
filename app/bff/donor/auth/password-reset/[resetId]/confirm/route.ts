import { bffJson } from "@/lib/api/bff";
import { ApiError } from "@/lib/api/errors";
import { donorError, donorFailure, postPublicAuth, readDonorForm, textField } from "@/lib/account/bff";
import { passwordAcceptable } from "@/lib/account/password";
import { isPublicId } from "@/lib/account/query";
import { clientIp } from "@/lib/auth/http";
import { type AttemptOutcome, donorCodeLimiter, tooManyAttemptsMessage } from "@/lib/auth/rate-limit";

const WRONG_CODE = new Set(["OTP_WRONG", "OTP_LOCKED", "OTP_EXPIRED"]);

/**
 * Set a new password with the SMS code: `{ code, newPassword }` → POST
 * /api/auth/v1/password-reset/{resetId}/confirm. Every session of the
 * account ends; the donor then signs in with the new password.
 */
export async function POST(request: Request, { params }: { params: Promise<{ resetId: string }> }) {
  const { resetId } = await params;
  if (!isPublicId(resetId)) return donorError(404, "NOT_FOUND", "We couldn't find that password reset.");

  let code: string;
  let newPassword: string;
  try {
    const body = await readDonorForm(request);
    code = textField(body, "code", 8).trim();
    newPassword = textField(body, "newPassword", 128);
  } catch (error) {
    return donorFailure(error, "donor/password-reset confirm");
  }
  if (!/^\d{4,8}$/.test(code)) return donorError(400, "OTP_WRONG", "Enter the code from the SMS.");
  if (!passwordAcceptable(newPassword)) return donorError(400, "WEAK_PASSWORD", "Choose a stronger password.");

  const attempt = donorCodeLimiter.begin(clientIp(request), resetId);
  if (attempt.retryAfter > 0) {
    return donorError(429, "TOO_MANY_ATTEMPTS", tooManyAttemptsMessage(attempt.retryAfter, "wrong codes"), {
      "Retry-After": String(attempt.retryAfter),
    });
  }
  const outcome: { value: AttemptOutcome } = { value: "neutral" };
  try {
    await postPublicAuth(
      `/api/auth/v1/password-reset/${encodeURIComponent(resetId)}/confirm`,
      { code, newPassword },
      "donor/password-reset confirm",
    );
    outcome.value = "success";
    return bffJson({ success: true, data: { changed: true } });
  } catch (error) {
    if (error instanceof ApiError && error.code && WRONG_CODE.has(error.code)) outcome.value = "failure";
    return donorFailure(error, "donor/password-reset confirm");
  } finally {
    attempt.finish(outcome.value);
  }
}
