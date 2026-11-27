import type { AppRole } from "@/lib/api/types";

export const ACCESS_TOKEN_COOKIE = "ezac_access_token";
export const REFRESH_TOKEN_COOKIE = "ezac_refresh_token";
/** Set at login when the account must change its password; the dashboard is closed until it is. */
export const PASSWORD_CHANGE_COOKIE = "ezac_password_change";

/**
 * Donor session cookies, separate from the staff ones and scoped to the donor
 * BFF: the browser only sends them to /bff/donor/*, so no staff page or staff
 * BFF route ever receives a donor token (see lib/auth/donor-session.ts).
 */
export const DONOR_ACCESS_TOKEN_COOKIE = "ezac_donor_access";
export const DONOR_REFRESH_TOKEN_COOKIE = "ezac_donor_refresh";
export const DONOR_COOKIE_PATH = "/bff/donor";

export const STAFF_ROLES = ["ADMIN", "FIELD_OFFICER"] as const;
export const APP_ROLES = ["ADMIN", "FIELD_OFFICER", "BRANCH"] as const;

/**
 * A public-site donor. Deliberately not in STAFF_ROLES or APP_ROLES: a donor
 * account must never open the staff portal. The backend grants DONOR only to
 * donors; staff and households never carry it.
 */
export const DONOR_ROLE = "DONOR";
/** The household (beneficiary) app's role. */
export const HOUSEHOLD_ROLE = "BENEFICIARY";

function normalizedRoleSet(roles: string[]): Set<string> {
  return new Set(roles.map((role) => role.trim().toUpperCase()).filter(Boolean));
}

export function hasStaffRole(roles: string[]): boolean {
  const set = normalizedRoleSet(roles);
  return STAFF_ROLES.some((role) => set.has(role));
}

export function isAdminRole(roles: string[]): boolean {
  return normalizedRoleSet(roles).has("ADMIN");
}

export function isBranchRole(roles: string[]): boolean {
  return normalizedRoleSet(roles).has("BRANCH");
}

export function hasDonorRole(roles: string[]): boolean {
  return normalizedRoleSet(roles).has(DONOR_ROLE);
}

/**
 * The backend's "donor account": DONOR and no staff or household role. Only
 * such an account may use the donor pages and the donor BFF.
 */
export function isDonorOnly(roles: string[]): boolean {
  const set = normalizedRoleSet(roles);
  return set.has(DONOR_ROLE) && !set.has(HOUSEHOLD_ROLE) && !APP_ROLES.some((role) => set.has(role));
}

/**
 * An app user (donor or household) without an EZAC staff role. Such an
 * account gets nothing in the staff portal, not even with TRUST_ROLELESS_ACCOUNTS.
 */
export function isAppUserOnly(roles: string[]): boolean {
  const set = normalizedRoleSet(roles);
  return (set.has(DONOR_ROLE) || set.has(HOUSEHOLD_ROLE)) && !APP_ROLES.some((role) => set.has(role));
}

export function filterAppRoles(roles: string[]): AppRole[] {
  const set = normalizedRoleSet(roles);
  return APP_ROLES.filter((role) => set.has(role));
}

/**
 * Each role's home in the portal, the same page the sidebar logo and the
 * breadcrumb root lead to: My branch for branch officers, Overview (which
 * also holds a field officer's drafts and returned work) for everyone else.
 */
export function defaultDashboardPath(roles: string[]): string {
  if (isBranchRole(roles) && !hasStaffRole(roles)) return "/dashboard/branch";
  return "/dashboard";
}
