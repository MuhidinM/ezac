import { gatewayRequest } from "@/lib/api/gateway";
import { withDonorAccess } from "@/lib/auth/donor-session";

/** This Hijri year's and all-time giving: GET /api/payments/v1/me/giving-summary. */
export async function GET() {
  return withDonorAccess(
    (accessToken) =>
      gatewayRequest<unknown>("/api/payments/v1/me/giving-summary", { accessToken, label: "donor/giving-summary" }),
    "donor/giving-summary",
  );
}
