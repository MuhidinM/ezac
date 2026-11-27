import { donorError } from "@/lib/account/bff";
import { hijriYear } from "@/lib/account/query";
import { proxyDonorFile } from "@/lib/auth/donor-session";
import { isLocale } from "@/lib/i18n/config";

/**
 * The donor's annual giving statement (PDF) for a Hijri year: GET
 * /api/payments/v1/me/statement?year=<Hijri>. The service writes it in the
 * Accept-Language, so the page's language is passed on.
 */
export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  const raw = search.get("year");
  const year = hijriYear(raw);
  if (raw && year === null) return donorError(400, "INVALID_REQUEST", "Choose a year from the list.");
  const lang = search.get("lang");
  return proxyDonorFile(
    `/api/payments/v1/me/statement${year === null ? "" : `?year=${year}`}`,
    "donor/statement",
    isLocale(lang) ? { "Accept-Language": lang } : {},
  );
}
