import { ApiError } from "@/lib/api/errors";
import { gatewayRequest } from "@/lib/api/gateway";
import { filtersFromSearch, historyQuery } from "@/lib/account/query";
import { withDonorAccess } from "@/lib/auth/donor-session";

/**
 * The donor's payment history: GET /api/payments/v1/me/payments with page,
 * limit, type, from, to (inclusive dates) and causeId. Only those
 * parameters are passed on, after the same checks the page makes.
 */
export async function GET(request: Request) {
  const query = historyQuery(filtersFromSearch(new URL(request.url).searchParams));
  return withDonorAccess(async (accessToken) => {
    if (!query.ok) throw new ApiError("Check the filters.", 400, [], null, "INVALID_REQUEST");
    return gatewayRequest<unknown>(`/api/payments/v1/me/payments?${query.query}`, {
      accessToken,
      label: "donor/payments",
    });
  }, "donor/payments");
}
