/**
 * Passwords that meet the length and character rules but are among the first
 * an attacker tries: a well-known word (or one everybody links to EZAC) with
 * digits and symbols around it, or mostly one run of keys. Passwords leaked
 * from other sites can only be checked where they are stored (Keycloak).
 */
const WORDS = [
  // The usual suspects.
  "password", "passcode", "passwd", "pass", "welcome", "administrator", "admin", "user", "login", "qwerty",
  "qwertyuiop", "asdf", "asdfgh", "asdfghjkl", "zxcvbn", "zxcvbnm", "abc", "abcd", "abcdef", "letmein", "changeme",
  "default", "temporary", "temp", "test", "secret", "master", "root", "guest", "hello", "iloveyou", "monkey",
  "dragon", "sunshine", "princess", "football", "superman", "computer", "internet", "google", "facebook", "samsung",
  "summer", "winter", "spring", "autumn", "my", "the", "new",
  // This organisation and country.
  "ezac", "ezaac", "zakat", "zakah", "awqaf", "waqf", "commission", "staff", "branch", "officer", "donor", "ethiopia",
  "ethiopian", "addis", "ababa", "habesha", "abyssinia", "coop", "bank", "islam", "muslim", "allah", "bismillah",
  "ramadan",
];
const ONLY_WORDS = new RegExp(`^(?:${WORDS.join("|")})+$`);

const LOOKALIKES: Record<string, string> = {
  "@": "a", "4": "a", "3": "e", "1": "i", "!": "i", "0": "o", "$": "s", "5": "s", "7": "t",
};

/** The longest stretch of equal or neighbouring characters: "aaaa", "12345", "4321". */
function longestRun(text: string): number {
  let longest = 1;
  for (const step of [0, 1, -1]) {
    let run = 1;
    for (let i = 1; i < text.length; i += 1) {
      run = text.charCodeAt(i) - text.charCodeAt(i - 1) === step ? run + 1 : 1;
      longest = Math.max(longest, run);
    }
  }
  return longest;
}

export function isCommonPassword(password: string): boolean {
  const lower = password.toLowerCase();
  if (longestRun(lower) * 2 >= lower.length) return true;
  // What is left without the digits and symbols put around it.
  const core = lower.replace(/^[^a-z]+|[^a-z]+$/g, "");
  const spelled = core.replace(/[^a-z]/g, (char) => LOOKALIKES[char] ?? "");
  return ONLY_WORDS.test(spelled) || ONLY_WORDS.test(core.replace(/[^a-z]/g, ""));
}
