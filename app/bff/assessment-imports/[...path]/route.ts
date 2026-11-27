import { createProxy } from "@/lib/api/proxy";

/**
 * Excel import of offline assessments on beneficiary-service (contract 25.5).
 * Its own route for the longer wait: a dry run or a 500-row import is checked
 * row by row before the server answers, which can outlast the back office's
 * 30 s (JSON) and 60 s (upload) limits. Multipart uploads (capped at 25 MB
 * here, 5 MB by the gateway) and the .xlsx downloads pass through createProxy.
 *
 * Who may call each prefix (mirrors the UI; the gateway still decides):
 *
 * | Prefix          | Access | UI callers                                                         |
 * | --------------- | ------ | ------------------------------------------------------------------ |
 * | import/template | staff  | Download template (field officers; the gateway refuses ADMIN)      |
 * | imports         | portal | Upload and dry run (field officers); history, one import and the  |
 * |                 |        | error report (ADMIN, FIELD_OFFICER, BRANCH, scoped by the server)  |
 *
 * There is no officer-only BFF rule: "staff" (ADMIN or FIELD_OFFICER) is the
 * narrowest, and POST imports shares the "portal" prefix with the history.
 */
export const { GET, POST } = createProxy({
  label: "assessment-imports",
  upstreamPrefix: "/api/beneficiaries/v1/assessments",
  timeoutMs: 180_000,
  allowedPrefixes: {
    "import/template": "staff",
    imports: "portal",
  },
});
