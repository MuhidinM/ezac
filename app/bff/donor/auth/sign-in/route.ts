import { bffJson } from "@/lib/api/bff";
import { ApiError } from "@/lib/api/errors";
import { logEvent, oneLine } from "@/lib/api/log";
import { readUpstreamJson, upstreamFetch } from "@/lib/api/upstream";
import { donorError, donorFailure, readDonorForm, textField } from "@/lib/account/bff";
import { rotateCsrfToken } from "@/lib/auth/csrf-cookie";
import { knownDevice, rememberDevice } from "@/lib/auth/device";
import { checkDonorToken, revokeSession, setDonorCookies } from "@/lib/auth/donor-session";
import { clientIp } from "@/lib/auth/http";
import { type AttemptOutcome, UNKNOWN_IP, donorLoginLimiter, tooManyAttemptsMessage } from "@/lib/auth/rate-limit";
import { AUTH_REQUEST_TIMEOUT_MS, shouldUseSecureCookies } from "@/lib/auth/session";
import { errorText, readTokens } from "@/lib/auth/tokens";
import { isValidEthiopianPhone, normalizePhoneToE164 } from "@/lib/registration/phone";

const INVALID_CREDENTIALS = "Wrong phone number or password.";
const SERVICE_DOWN = "The sign-in service is not responding. Try again in a moment.";
const NOT_A_DONOR = "This account can't sign in here. Staff use the staff portal; households use the EZAC app.";

/**
 * Donor sign-in on the public site: `{ phone, password }`. Only a donor
 * account (DONOR and no staff or household role) gets a session, in the
 * donor cookies (lib/auth/donor-session.ts). Staff and household accounts
 * are refused and their new session is ended at once.
 */
export async function POST(request: Request) {
  let phone: string;
  let password: string;
  try {
    const body = await readDonorForm(request);
    phone = textField(body, "phone", 32).trim();
    password = textField(body, "password", 128);
  } catch (error) {
    return donorFailure(error, "donor/sign-in");
  }
  if (!phone || !password) return donorError(400, "VALIDATION_FAILED", "Phone number and password are required.");
  // Donor logins are always the phone number.
  if (!isValidEthiopianPhone(phone)) return donorError(400, "INVALID_PHONE", "Enter an Ethiopian mobile number.");
  if (password.length > 128) return donorError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS);

  const username = normalizePhoneToE164(phone);
  const ip = clientIp(request);
  const attempt = donorLoginLimiter.begin(ip, username, await knownDevice(username));
  if (attempt.retryAfter > 0) {
    return donorError(429, "TOO_MANY_ATTEMPTS", tooManyAttemptsMessage(attempt.retryAfter), {
      "Retry-After": String(attempt.retryAfter),
    });
  }
  const outcome: { value: AttemptOutcome } = { value: "neutral" };
  try {
    return await signIn(request, username, password, ip, outcome);
  } catch (error) {
    return donorFailure(error, "donor/sign-in");
  } finally {
    attempt.finish(outcome.value);
  }
}

async function signIn(
  request: Request,
  username: string,
  password: string,
  ip: string,
  outcome: { value: AttemptOutcome },
) {
  let call;
  try {
    call = await upstreamFetch(
      "/api/auth/v1/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(ip === UNKNOWN_IP ? {} : { "X-Forwarded-For": ip }) },
        body: JSON.stringify({ username, password }),
      },
      { label: "donor/sign-in", timeoutMs: AUTH_REQUEST_TIMEOUT_MS },
    );
  } catch (error) {
    if (error instanceof ApiError) return donorError(error.status, "SERVICE_UNAVAILABLE", SERVICE_DOWN);
    throw error;
  }
  const parsed = await readUpstreamJson(call);
  const payload = parsed.kind === "json" ? parsed.value : null;

  if (!call.response.ok) {
    const status = call.response.status;
    if (status === 400 || status === 401 || status === 403) {
      outcome.value = "failure";
      logEvent("warn", "donor_login_refused", {
        requestId: call.requestId,
        status,
        reason: oneLine(errorText(payload, "no reason given"), 200),
      });
      return donorError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS);
    }
    if (status === 429) {
      return donorError(429, "TOO_MANY_ATTEMPTS", tooManyAttemptsMessage(15 * 60), { "Retry-After": String(15 * 60) });
    }
    return donorError(status === 504 || status === 408 ? 504 : 502, "SERVICE_UNAVAILABLE", SERVICE_DOWN);
  }

  const tokens = readTokens(payload);
  if (!tokens) {
    logEvent("error", "donor_login_unreadable", { requestId: call.requestId, message: "login returned no tokens" });
    return donorError(502, "SERVICE_UNAVAILABLE", SERVICE_DOWN);
  }

  const check = await checkDonorToken(tokens.accessToken);
  if (check.kind === "unavailable") {
    await revokeSession(tokens.refreshToken, "donor/sign-in revoke");
    return donorError(503, "SERVICE_UNAVAILABLE", SERVICE_DOWN);
  }
  if (check.kind !== "donor") {
    // The password was right, so don't count a failure; but no session is kept.
    await revokeSession(tokens.refreshToken, "donor/sign-in revoke");
    logEvent("warn", "donor_login_not_donor", {
      requestId: call.requestId,
      message: "signed in on the donor page with a staff or household account; refused",
    });
    return donorError(403, "NOT_DONOR_ACCOUNT", NOT_A_DONOR);
  }

  outcome.value = "success";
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
  await rememberDevice(request, username);
  return bffJson({ success: true, data: { signedIn: true }, message: "Signed in" });
}
