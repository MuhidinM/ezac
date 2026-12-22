import { bffJson } from "@/lib/api/bff";
import { currentCsrfToken } from "@/lib/auth/csrf-cookie";

/**
 * This browser's CSRF token, for the x-csrf-token header of every /bff write
 * (lib/auth/csrf.ts). There are no CORS headers, so only our own pages can
 * read the answer.
 */
export async function GET(request: Request) {
  return bffJson({ success: true, data: { token: await currentCsrfToken(request) } });
}
