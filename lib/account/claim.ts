/**
 * Claiming an earlier guest payment (POST /me/payments/claim with
 * `{paymentId, paymentToken}`, answers 5.1). The backend is asking the mobile
 * team to show both together as one "claim code" on the payment's receipt.
 * Its format is not defined yet, so a pasted code is split on the separators
 * people and apps commonly use; anything else stays in the field as typed.
 */

import { isPublicId } from "@/lib/account/query";

export type ClaimParts = { paymentId: string; paymentToken: string };

/** The token is opaque: one run of the characters of base64, base64url and hex, with a letter or digit. */
const TOKEN = /^(?=.*[A-Za-z0-9])[A-Za-z0-9_\-+/=.~]{1,256}$/;
const MIN_SINGLE_TOKEN = 16;

/**
 * Separators in the order they are tried. Whitespace and "|" first: neither
 * can be part of a payment id. ":" and "." can be (ids allow them), so they
 * only split a code that has exactly one of them.
 */
const SEPARATORS: { pattern: RegExp; single?: boolean }[] = [
  { pattern: /\s+/ },
  { pattern: /\|/ },
  { pattern: /,/ },
  { pattern: /;/ },
  { pattern: /\// },
  { pattern: /#/ },
  { pattern: /:/, single: true },
  { pattern: /\./, single: true },
];

/** The payment id and token in a pasted claim code, or null when it isn't one. */
export function splitClaimCode(input: string): ClaimParts | null {
  const value = input.trim();
  if (!value) return null;
  for (const { pattern, single } of SEPARATORS) {
    const parts = value.split(pattern).map((part) => part.trim()).filter(Boolean);
    if (parts.length !== 2) continue;
    const [paymentId, paymentToken] = parts;
    // A short tail after ":" or "." is more likely part of the id than a token.
    if (single && (value.split(pattern).length !== 2 || paymentToken.length < MIN_SINGLE_TOKEN)) continue;
    if (isPublicId(paymentId) && TOKEN.test(paymentToken)) return { paymentId, paymentToken };
  }
  return null;
}
