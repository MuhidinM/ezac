import { bffJson } from "@/lib/api/bff";
import { ApiError } from "@/lib/api/errors";
import { donorError, donorFailure, postPublicAuth, readDonorForm, textField } from "@/lib/account/bff";
import { passwordAcceptable } from "@/lib/account/password";
import { isPublicId } from "@/lib/account/query";
import { rotateCsrfToken } from "@/lib/auth/csrf-cookie";
import { checkDonorToken, revokeSession, setDonorCookies } from "@/lib/auth/donor-session";
import { clientIp } from "@/lib/auth/http";
import { type AttemptOutcome, donorCodeLimiter, tooManyAttemptsMessage } from "@/lib/auth/rate-limit";
import { shouldUseSecureCookies } from "@/lib/auth/session";
import { readTokens } from "@/lib/auth/tokens";

/** Codes that mean a wrong guess, which the limiter counts. */
const WRONG_CODE = new Set(["OTP_WRONG", "OTP_LOCKED", "OTP_EXPIRED"]);

/**
 * Finish a donor sign-up: `{ otp, password }` → POST
 * /api/auth/v1/donors/signup/{signupId}/verify. The service creates the DONOR
 * account and signs it in; the tokens go into the donor cookies. When the
 * account was created but the automatic sign-in failed, the page sends the
 * donor to sign in (`signedIn: false`).
 */
export async function POST(request: Request, { params }: { params: Promise<{ signupId: string }> }) {
  const { signupId } = await params;
  if (!isPublicId(signupId)) return donorError(404, "NOT_FOUND", "We couldn't find that sign-up.");

  let otp: string;
  let password: string;
  try {
    const body = await readDonorForm(request);
    otp = textField(body, "otp", 8).trim();
    password = textField(body, "password", 128);
  } catch (error) {
    return donorFailure(error, "donor/sign-up verify");
  }
  if (!/^\d{4,8}$/.test(otp)) return donorError(400, "OTP_WRONG", "Enter the code from the SMS.");
  if (!passwordAcceptable(password)) return donorError(400, "WEAK_PASSWORD", "Choose a stronger password.");

  const attempt = donorCodeLimiter.begin(clientIp(request), signupId);
  if (attempt.retryAfter > 0) {
    return donorError(429, "TOO_MANY_ATTEMPTS", tooManyAttemptsMessage(attempt.retryAfter, "wrong codes"), {
      "Retry-After": String(attempt.retryAfter),
    });
  }
  const outcome: { value: AttemptOutcome } = { value: "neutral" };
  try {
    const answer = await postPublicAuth(
      `/api/auth/v1/donors/signup/${encodeURIComponent(signupId)}/verify`,
      { otp, password },
      "donor/sign-up verify",
    );
    outcome.value = "success";
    const tokens = readTokens({ success: true, data: answer.data });
    if (!tokens) return bffJson({ success: true, data: { signedIn: false } });

    // A brand-new sign-up is a donor account; check anyway before keeping the session.
    const check = await checkDonorToken(tokens.accessToken);
    if (check.kind !== "donor") {
      await revokeSession(tokens.refreshToken, "donor/sign-up revoke");
      return bffJson({ success: true, data: { signedIn: false } });
    }
    await setDonorCookies(
      {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
        refreshExpiresIn: tokens.refreshExpiresIn,
      },
      { secure: shouldUseSecureCookies(request) },
    );
    await rotateCsrfToken(request);
    return bffJson({ success: true, data: { signedIn: true } });
  } catch (error) {
    if (error instanceof ApiError && error.code && WRONG_CODE.has(error.code)) outcome.value = "failure";
    return donorFailure(error, "donor/sign-up verify");
  } finally {
    attempt.finish(outcome.value);
  }
}
