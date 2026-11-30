import { donorError } from "@/lib/account/bff";
import { proxyDonorFile } from "@/lib/auth/donor-session";

/**
 * A certificate PDF from the donor's own history: GET
 * /api/payments/v1/certificates/{certificateId}/pdf with the donor's token
 * (payment-service checks the payment belongs to this donor).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ certificateId: string }> }) {
  const { certificateId } = await params;
  if (!/^[A-Za-z0-9-]{1,64}$/.test(certificateId)) {
    return donorError(400, "INVALID_REQUEST", "That doesn't look like a certificate number.");
  }
  return proxyDonorFile(
    `/api/payments/v1/certificates/${encodeURIComponent(certificateId)}/pdf`,
    "donor/certificate",
  );
}
