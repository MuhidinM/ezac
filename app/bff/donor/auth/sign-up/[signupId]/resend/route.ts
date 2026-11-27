import { bffJson } from "@/lib/api/bff";
import { challengeView, donorError, donorFailure, postPublicAuth, smsLimitResponse } from "@/lib/account/bff";
import { isPublicId } from "@/lib/account/query";

/** A new sign-up code: POST /api/auth/v1/donors/signup/{signupId}/resend-otp. */
export async function POST(request: Request, { params }: { params: Promise<{ signupId: string }> }) {
  const { signupId } = await params;
  if (!isPublicId(signupId)) return donorError(404, "NOT_FOUND", "We couldn't find that sign-up.");
  const limited = smsLimitResponse(request);
  if (limited) return limited;
  try {
    const answer = await postPublicAuth(
      `/api/auth/v1/donors/signup/${encodeURIComponent(signupId)}/resend-otp`,
      undefined,
      "donor/sign-up resend",
    );
    return bffJson({ success: true, data: challengeView(answer.data, "signupId") });
  } catch (error) {
    return donorFailure(error, "donor/sign-up resend");
  }
}
