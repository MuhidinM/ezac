import { bffJson } from "@/lib/api/bff";
import { rotateCsrfToken } from "@/lib/auth/csrf-cookie";
import { clearDonorCookies, donorRefreshToken, revokeSession } from "@/lib/auth/donor-session";

/**
 * End the donor session: revoke the refresh token at the auth service, then
 * clear the donor cookies whatever the outcome. Staff cookies are untouched.
 */
export async function POST(request: Request) {
  const refreshToken = await donorRefreshToken();
  if (refreshToken) await revokeSession(refreshToken);
  await clearDonorCookies();
  await rotateCsrfToken(request);
  return bffJson({ success: true, data: null, message: "Signed out" });
}
