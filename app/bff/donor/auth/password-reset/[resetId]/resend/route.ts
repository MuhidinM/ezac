import { bffJson } from "@/lib/api/bff";
import { challengeView, donorError, donorFailure, postPublicAuth, smsLimitResponse } from "@/lib/account/bff";
import { isPublicId } from "@/lib/account/query";

/** A new reset code: POST /api/auth/v1/password-reset/{resetId}/resend. */
export async function POST(request: Request, { params }: { params: Promise<{ resetId: string }> }) {
  const { resetId } = await params;
  if (!isPublicId(resetId)) return donorError(404, "NOT_FOUND", "We couldn't find that password reset.");
  const limited = smsLimitResponse(request);
  if (limited) return limited;
  try {
    const answer = await postPublicAuth(
      `/api/auth/v1/password-reset/${encodeURIComponent(resetId)}/resend`,
      undefined,
      "donor/password-reset resend",
    );
    return bffJson({ success: true, data: challengeView(answer.data, "resetId") });
  } catch (error) {
    return donorFailure(error, "donor/password-reset resend");
  }
}
