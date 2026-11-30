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
 * Start a donor sign-up: `{ phone, fullName, locale }` → POST
 * /api/auth/v1/donors/signup, which texts a code to the phone. The answer is
 * the same whether or not the phone already has an account (the service sends
 * no code then), so this never tells a visitor who is registered.
 */
export async function POST(request: Request) {
  try {
    const body = await readDonorForm(request);
    const phone = textField(body, "phone", 32).trim();
    const fullName = textField(body, "fullName", 160).trim();
    if (!isValidEthiopianPhone(phone)) return donorError(400, "INVALID_PHONE", "Enter an Ethiopian mobile number.");
    if (fullName.length < 2 || fullName.length > 160) {
      return donorError(400, "VALIDATION_FAILED", "Enter your full name (2 to 160 characters).");
    }
    const limited = smsLimitResponse(request);
    if (limited) return limited;

    const answer = await postPublicAuth(
      "/api/auth/v1/donors/signup",
      { phone: normalizePhoneToE164(phone), fullName },
      "donor/sign-up",
      smsLanguage(body),
    );
    return bffJson({ success: true, data: challengeView(answer.data, "signupId") });
  } catch (error) {
    return donorFailure(error, "donor/sign-up");
  }
}
