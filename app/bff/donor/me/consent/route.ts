import { ApiError } from "@/lib/api/errors";
import { gatewayRequest } from "@/lib/api/gateway";
import { readDonorForm } from "@/lib/account/bff";
import { withDonorAccess } from "@/lib/auth/donor-session";

/** The privacy notice consent: GET /api/auth/v1/me/consent. */
export async function GET() {
  return withDonorAccess(
    (accessToken) => gatewayRequest<unknown>("/api/auth/v1/me/consent", { accessToken, label: "donor/consent" }),
    "donor/consent",
  );
}

/**
 * Accept or withdraw the privacy notice: `{ accepted, privacyNoticeVersion? }`
 * → PUT /api/auth/v1/me/consent (the current notice when no version is sent).
 */
export async function PUT(request: Request) {
  return withDonorAccess(async (accessToken) => {
    const body = await readDonorForm(request);
    if (typeof body.accepted !== "boolean") {
      throw new ApiError("Say whether you accept the privacy notice.", 400, [], null, "VALIDATION_FAILED");
    }
    const version = body.privacyNoticeVersion;
    const payload: Record<string, unknown> = { accepted: body.accepted };
    if (typeof version === "string" && /^[A-Za-z0-9._-]{1,32}$/.test(version)) payload.privacyNoticeVersion = version;
    return gatewayRequest<unknown>("/api/auth/v1/me/consent", {
      method: "PUT",
      body: JSON.stringify(payload),
      accessToken,
      label: "donor/consent",
    });
  }, "donor/consent");
}
