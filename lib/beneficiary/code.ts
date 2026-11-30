/**
 * Household codes (the BIN), RR §25.4.
 *
 * - New: EZW-{BRANCH}-{XXXXC}. BRANCH is the branch's code (2-4 letters),
 *   XXXX four random characters from CODE_ALPHABET and C a check character.
 * - Old: EZW-XXXX-XXXX. Still valid; no check character.
 *
 * The server matches codes ignoring case, spaces and dashes, so the grouping
 * shown here is only for people. A new code with a wrong check character gets
 * 400 BIN_CHECK_FAILED; checkCharacterError() refuses it first. Codes are never
 * re-issued, so a household has no "previous code" (answers 4.4).
 */

import { ApiError, errorMessage } from "@/lib/api/errors";

/** The 29 characters of new codes; 0, 1, B, I, L, O and S are left out as easy to misread. */
export const CODE_ALPHABET = "23456789ACDEFGHJKMNPQRTUVWXYZ";

const PREFIX = "EZW";
const MODULUS = CODE_ALPHABET.length; // 29, a prime

/** What a new code looks like, for placeholders and hints. */
export const CODE_EXAMPLE = "EZW-WLK-4K7MU";

export type ParsedCode =
  | { kind: "new"; branch: string; random: string; check: string; checkValid: boolean; display: string }
  | { kind: "old"; display: string };

/** Uppercase, without spaces, dashes or dots: the form the server compares. */
export function normalizeCode(input: string | null | undefined): string {
  return (input ?? "").toUpperCase().replace(/[\s.\-]+/g, "");
}

/**
 * The check character for four random characters, or null when one of them
 * is not in CODE_ALPHABET.
 *
 * The rule the backend confirmed (answers 4.1): only the five characters after
 * the branch code count, with weights 1 to 5, and 1·v1 + … + 5·v5 ≡ 0 (mod 29),
 * v being the position in CODE_ALPHABET. The branch letters do not count.
 * Valid: EZW-WLK-4K7MU, EZW-WLK-AAAAG, EZW-WLK-K7MCN.
 */
export function checkCharacter(random: string): string | null {
  const chars = random.toUpperCase();
  if (chars.length !== 4) return null;
  let sum = 0;
  for (let i = 0; i < 4; i += 1) {
    const value = CODE_ALPHABET.indexOf(chars[i]);
    if (value < 0) return null;
    sum += (i + 1) * value;
  }
  // 5 * c + sum ≡ 0 (mod 29); 6 is the inverse of 5 mod 29.
  const c = (((-sum * 6) % MODULUS) + MODULUS) % MODULUS;
  return CODE_ALPHABET[c];
}

function inAlphabet(value: string): boolean {
  return [...value].every((ch) => CODE_ALPHABET.includes(ch));
}

function newCode(branch: string, tail: string): ParsedCode | null {
  if (!/^[A-Z]{2,4}$/.test(branch) || tail.length !== 5 || !inAlphabet(tail)) return null;
  const random = tail.slice(0, 4);
  const check = tail[4];
  return {
    kind: "new",
    branch,
    random,
    check,
    checkValid: checkCharacter(random) === check,
    display: `${PREFIX}-${branch}-${tail}`,
  };
}

function oldCode(first: string, second: string): ParsedCode | null {
  if (!/^[A-Z0-9]{4}$/.test(first) || !/^[A-Z0-9]{4}$/.test(second)) return null;
  return { kind: "old", display: `${PREFIX}-${first}-${second}` };
}

/**
 * Read a code typed in any form. Groups the person typed (dashes, spaces,
 * dots) decide old against new; without them the length does, and an
 * ungrouped 11-character code is new only when its check character fits
 * (EZW + 3 letters + 5 and EZW + 4 + 4 have the same length).
 */
export function parseCode(input: string | null | undefined): ParsedCode | null {
  const groups = (input ?? "").toUpperCase().split(/[\s.\-]+/).filter(Boolean);
  if (groups.length === 3 && groups[0] === PREFIX) {
    return newCode(groups[1], groups[2]) ?? oldCode(groups[1], groups[2]);
  }

  const compact = normalizeCode(input);
  if (!compact.startsWith(PREFIX)) return null;
  const rest = compact.slice(PREFIX.length);
  if (rest.length === 7) return newCode(rest.slice(0, 2), rest.slice(2));
  if (rest.length === 9) return newCode(rest.slice(0, 4), rest.slice(4));
  if (rest.length === 8) {
    const asNew = newCode(rest.slice(0, 3), rest.slice(3));
    if (asNew?.kind === "new" && asNew.checkValid) return asNew;
    return oldCode(rest.slice(0, 4), rest.slice(4));
  }
  return null;
}

/** EZW-XXXX-XXXX. */
export function isOldFormat(input: string | null | undefined): boolean {
  return parseCode(input)?.kind === "old";
}

/** EZW-{BRANCH}-{XXXXC}, whether or not the check character fits. */
export function isNewFormat(input: string | null | undefined): boolean {
  return parseCode(input)?.kind === "new";
}

/** Either format, typed in any form. */
export function looksLikeCode(input: string | null | undefined): boolean {
  return parseCode(input) !== null;
}

/** The code grouped for reading (EZW-WLK-4K7MU); anything else uppercased and trimmed. */
export function formatCode(input: string | null | undefined): string {
  return parseCode(input)?.display ?? (input ?? "").trim().toUpperCase();
}

/** Why a new-format code can't be used (its last character doesn't fit), else null. Old codes pass. */
export function checkCharacterError(input: string | null | undefined): string | null {
  const parsed = parseCode(input);
  if (parsed?.kind !== "new" || parsed.checkValid) return null;
  return `${parsed.display} isn't a valid code: its last character doesn't match the rest. Check the card for a typo.`;
}

/**
 * Shape a code as it is typed: uppercase, only letters, digits and dashes,
 * "EZW-" added when missing, and a dash after four characters of the middle
 * group. A new code with a 2- or 3-letter branch needs the dash typed after
 * the branch letters; without it the server still matches the code.
 */
export function maskCodeInput(raw: string): string {
  let value = raw
    .toUpperCase()
    .replace(/[\s.]+/g, "-")
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-/, "");
  if (!value) return "";

  if (!value.startsWith(PREFIX)) {
    // "E" or "EZ" may be the start of the prefix; anything else is a code without it.
    if (PREFIX.startsWith(value.replace(/-/g, ""))) return value.replace(/-/g, "");
    value = `${PREFIX}-${value}`;
  }

  const after = value.slice(PREFIX.length).replace(/^-?/, "");
  if (value.length === PREFIX.length) return PREFIX;
  const groups = after.split("-");
  let middle = groups[0];
  let last = groups.slice(1).join("");
  let secondDash = groups.length > 1;
  if (middle.length > 4) {
    last = middle.slice(4) + last;
    middle = middle.slice(0, 4);
    secondDash = true;
  }
  return secondDash ? `${PREFIX}-${middle}-${last.slice(0, 5)}` : `${PREFIX}-${middle}`;
}

/**
 * What to tell someone whose code lookup (GET beneficiaries/by-bin/{code})
 * failed: no such household, a wrong check character, or the error itself.
 */
export function codeLookupMessage(error: unknown, input: string): string {
  const code = formatCode(input);
  if (error instanceof ApiError) {
    if (error.status === 404) return `No household has the code ${code}.`;
    if (error.code === "BIN_CHECK_FAILED") {
      return `${code} isn't a valid code: its last character doesn't match the rest. Check it for a typo.`;
    }
  }
  return errorMessage(error, "Couldn't look up the household code.");
}
