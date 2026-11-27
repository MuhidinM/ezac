import { bffJson } from "@/lib/api/bff";
import {
  challengeView,
  donorError,
  donorFailure,
  postPublicAuth,
  readDonorForm,
  smsLanguage,
  smsLimitResponse,
  textField,
} from "@/lib/account/bff";
import { isValidEthiopianPhone, normalizePhoneToE164 } from "@/lib/registration/phone";

/**
 * Forgotten password: `{ phone, locale }` → POST /api/auth/v1/password-reset.
 * The service texts a code only to a donor or household login and answers
 * the same for every phone (staff accounts can't use this flow).
 */
export async function POST(request: Request) {
  try {
    const body = await readDonorForm(request);
    const phone = textField(body, "phone", 32).trim();
    if (!isValidEthiopianPhone(phone)) return donorError(400, "INVALID_PHONE", "Enter an Ethiopian mobile number.");
    const limited = smsLimitResponse(request);
    if (limited) return limited;

    const answer = await postPublicAuth(
      "/api/auth/v1/password-reset",
      { username: normalizePhoneToE164(phone) },
      "donor/password-reset",
      smsLanguage(body),
    );
    return bffJson({ success: true, data: challengeView(answer.data, "resetId") });
  } catch (error) {
    return donorFailure(error, "donor/password-reset");
  }
}
