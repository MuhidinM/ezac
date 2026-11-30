import { ApiError } from "@/lib/api/errors";
import { gatewayRequest } from "@/lib/api/gateway";
import { hijriYear } from "@/lib/account/query";
import { type Allocation, readAllocation } from "@/lib/account/allocation";
import { withDonorAccess } from "@/lib/auth/donor-session";

/**
 * "Where your zakat went": GET /api/payments/v1/me/allocation?year=<Hijri>.
 * Commission-wide totals by fund, region and track; only those aggregates
 * are passed on (readAllocation drops anything else).
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("year");
  const year = hijriYear(raw);
  return withDonorAccess(async (accessToken) => {
    if (raw && year === null) throw new ApiError("Choose a year from the list.", 400, [], null, "INVALID_REQUEST");
    const data = await gatewayRequest<Allocation>(
      `/api/payments/v1/me/allocation${year === null ? "" : `?year=${year}`}`,
      { accessToken, label: "donor/allocation" },
    );
    return readAllocation(data);
  }, "donor/allocation");
}
