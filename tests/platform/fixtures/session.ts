import {
  ACCESS_TOKEN_COOKIE,
  DONOR_ACCESS_TOKEN_COOKIE,
  DONOR_REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from "@/lib/auth/constants";
import { SESSION_CLOCK_COOKIE, clockValue, newClock } from "@/lib/auth/session-clock";

/**
 * Session cookies as a sign-in just now leaves them: the tokens and their
 * signed times. tests/security/session-timeout.test.ts covers the times.
 */
export function signedInCookies(cookies: Record<string, string>): Record<string, string> {
  const staff = { access: cookies[ACCESS_TOKEN_COOKIE], refresh: cookies[REFRESH_TOKEN_COOKIE] };
  const donor = { access: cookies[DONOR_ACCESS_TOKEN_COOKIE], refresh: cookies[DONOR_REFRESH_TOKEN_COOKIE] };
  return {
    ...cookies,
    ...(staff.access || staff.refresh ? { [SESSION_CLOCK_COOKIE.staff]: clockValue("staff", newClock(), staff) } : {}),
    ...(donor.access || donor.refresh ? { [SESSION_CLOCK_COOKIE.donor]: clockValue("donor", newClock(), donor) } : {}),
  };
}
