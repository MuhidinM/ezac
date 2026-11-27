/**
 * Donor-facing error text. The auth and payment services answer in English
 * with a machine-readable `code`; the donor pages show their own translated
 * sentence for each code they know (dictionary `account.errors`), so every
 * language reads the same. Unknown codes fall back by HTTP status.
 */

export type DonorErrorKey =
  | "generic"
  | "network"
  | "serviceDown"
  | "sessionEnded"
  | "invalidCredentials"
  | "tooManyAttempts"
  | "notDonorAccount"
  | "invalidPhone"
  | "weakPassword"
  | "otpWrong"
  | "otpExpired"
  | "otpLocked"
  | "flowExpired"
  | "alreadyCompleted"
  | "resendLimit"
  | "smsLimit"
  | "smsFailed"
  | "otpUnavailable"
  | "phoneTaken"
  | "claimTokenInvalid"
  | "alreadyClaimed"
  | "notFound"
  | "wrongPassword"
  | "invalidRequest";

const BY_CODE: Record<string, DonorErrorKey> = {
  INVALID_CREDENTIALS: "invalidCredentials",
  TOO_MANY_ATTEMPTS: "tooManyAttempts",
  NOT_DONOR_ACCOUNT: "notDonorAccount",
  ROLE_NOT_ALLOWED: "notDonorAccount",
  PAYER_NOT_ALLOWED: "notDonorAccount",
  INVALID_PHONE: "invalidPhone",
  WEAK_PASSWORD: "weakPassword",
  OTP_WRONG: "otpWrong",
  OTP_EXPIRED: "otpExpired",
  OTP_LOCKED: "otpLocked",
  SIGNUP_EXPIRED: "flowExpired",
  EXPIRED: "flowExpired",
  ALREADY_COMPLETED: "alreadyCompleted",
  OTP_RESEND_LIMIT: "resendLimit",
  SIGNUP_LIMIT: "smsLimit",
  RESET_LIMIT: "smsLimit",
  SMS_LIMIT: "smsLimit",
  SMS_DELIVERY_FAILED: "smsFailed",
  OTP_UNAVAILABLE: "otpUnavailable",
  PHONE_ALREADY_REGISTERED: "phoneTaken",
  CLAIM_TOKEN_INVALID: "claimTokenInvalid",
  ALREADY_CLAIMED: "alreadyClaimed",
  NOT_FOUND: "notFound",
  CURRENT_PASSWORD_INVALID: "wrongPassword",
  SESSION_ENDED: "sessionEnded",
  SESSION_EXPIRED: "sessionEnded",
  TOKEN_EXPIRED: "sessionEnded",
  TOKEN_INVALID: "sessionEnded",
  TOKEN_MISSING: "sessionEnded",
  ACCOUNT_DISABLED: "sessionEnded",
  VALIDATION_FAILED: "invalidRequest",
  INVALID_REQUEST: "invalidRequest",
  MALFORMED_REQUEST: "invalidRequest",
};

/** Which sentence to show for an error answer. Status 0 means no answer at all (offline). */
export function donorErrorKey(code: string | null | undefined, status: number): DonorErrorKey {
  const known = code ? BY_CODE[code.trim().toUpperCase()] : undefined;
  if (known) return known;
  if (status === 0) return "network";
  if (status === 401) return "sessionEnded";
  if (status === 403) return "notDonorAccount";
  if (status === 404) return "notFound";
  if (status === 429) return "tooManyAttempts";
  if (status === 413 || status === 400 || status === 422) return "invalidRequest";
  if (status >= 500) return "serviceDown";
  return "generic";
}
