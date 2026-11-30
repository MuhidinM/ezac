import { createProxy } from "@/lib/api/proxy";

/**
 * Means-testing back office on beneficiary-service.
 *
 * Who may call each prefix (mirrors the UI; the gateway still decides):
 *
 * | Prefix                  | Access | UI callers                                                                 |
 * | ----------------------- | ------ | -------------------------------------------------------------------------- |
 * | admin/field-officers    | admin  | Field officers pages (admin); officer filter on Assessments (isAdmin);     |
 * |                         |        | reassign officer on an assessment (isAdmin)                                |
 * | admin/staff-assignments | admin  | Field officers > detail (admin)                                            |
 * | admin/scoring-configs   | admin  | Scoring (admin)                                                            |
 * | admin/branches          | admin  | Branches list, edit, reset password, revoke codes (admin)                  |
 * | admin/pool              | admin  | Disbursement pool (admin); pool queue card on Overview (isAdmin);          |
 * |                         |        | PATCH admin/pool/{id}/track and admin/pool/whitelist/{id}/track (RR 25.3)  |
 * | admin/whitelist         | admin  | Whitelist page (admin); add/decide in the whitelist panel (isAdmin)        |
 * | whitelist-entries       | portal | evidence links in the whitelist panel (HQ and branch, on assessments)      |
 * | assessments             | portal | Assessments list/detail (hq, branch), wizard (officer), queue cards        |
 * | beneficiaries           | portal | Beneficiaries (hq); whitelist status/request on an assessment (branch);    |
 * |                         |        | beneficiaries/by-bin/{code}: code search on Beneficiaries (hq)             |
 * | staff                   | staff  | Register beneficiary: staff/me, staff/beneficiaries (hq)                   |
 * | analytics               | staff  | Overview (hq; branch users are sent to their branch page)                  |
 * | branch/analytics        | portal | My branch (branch)                                                         |
 * | admin/bank-change-requests | admin | Payout account changes waiting for a second ADMIN (admin)               |
 * | admin/audit-log         | admin  | Household and sign-in audit logs (admin)                                   |
 * | payout-banks            | staff  | Bank pickers on household edit and registration                           |
 * | assessments/import      | staff  | none: the Excel import uses /bff/assessment-imports (longer timeout);     |
 * | assessments/imports     | portal | these keep the same rules for any call through here                       |
 */
export const { GET, POST, PATCH, PUT, DELETE } = createProxy({
  label: "backoffice",
  upstreamPrefix: "/api/beneficiaries/v1",
  allowedPrefixes: {
    "admin/field-officers": "admin",
    "admin/staff-assignments": "admin",
    "admin/scoring-configs": "admin",
    "admin/branches": "admin",
    "admin/pool": "admin",
    "admin/whitelist": "admin",
    "whitelist-entries": "portal",
    assessments: "portal",
    beneficiaries: "portal",
    staff: "staff",
    analytics: "staff",
    "branch/analytics": "portal",
    "admin/bank-change-requests": "admin",
    "admin/audit-log": "admin",
    "payout-banks": "staff",
    "assessments/import": "staff",
    "assessments/imports": "portal",
  },
});
