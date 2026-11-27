import { gatewayRequest } from "@/lib/api/gateway";
import type { MeProfile } from "@/lib/api/types";
import { withDonorAccess } from "@/lib/auth/donor-session";
import { AUTH_REQUEST_TIMEOUT_MS } from "@/lib/auth/session";

/**
 * The signed-in donor's name and phone for the account page, from GET
 * /api/auth/v1/me; 401 when there is no donor session. Roles and the
 * account id stay on the server.
 */
export async function GET() {
  return withDonorAccess(async (accessToken) => {
    const profile = await gatewayRequest<MeProfile>("/api/auth/v1/me", {
      accessToken,
      label: "donor/session",
      timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
    });
    return {
      displayName: profile?.displayName?.trim() || null,
      phone: profile?.phone ?? null,
    };
  }, "donor/session");
}
