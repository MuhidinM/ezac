/**
 * A branch's code (RR §25.4): 2-4 letters, unique, the middle part of every
 * new household code of the branch (EZW-{BRANCH}-XXXXC). Without one the
 * branch can't generate codes (409 BRANCH_CODE_MISSING).
 *
 * The field is `code` on create, on PATCH and in the branch response; it is
 * stored in upper case, and a clash comes back as a field error on `code`
 * (answers 4.2), which the branch forms show on the field.
 */

/** Uppercase letters only, at most four: what the code field keeps as it is typed. */
export function maskBranchCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
}

/** Why a branch code can't be saved, or null when it can. Empty is "missing". */
export function branchCodeProblem(value: string | null | undefined): string | null {
  const code = (value ?? "").trim();
  if (!code) return "Enter a branch code of 2 to 4 letters.";
  if (!/^[A-Za-z]{2,4}$/.test(code)) return "Use 2 to 4 letters (A-Z), no digits or spaces.";
  return null;
}

/** A suggestion from the branch name: its first three letters ("Adama Branch" → "ADA"). */
export function suggestBranchCode(name: string): string {
  const letters = name.toUpperCase().replace(/[^A-Z]/g, "");
  return letters.length >= 2 ? letters.slice(0, 3) : "";
}

/** The error the backend sends when codes are generated for a branch without a code. */
export const BRANCH_CODE_MISSING = "BRANCH_CODE_MISSING";
