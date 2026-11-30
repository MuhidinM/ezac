/**
 * The auth service's password rules for donor sign-up and reset (RR §8.3):
 * at least 10 characters with an upper-case letter, a lower-case letter, a
 * digit and a symbol. The service also refuses the phone number and the last
 * 5 passwords; those only it can check (400 WEAK_PASSWORD).
 */
export function passwordChecks(password: string) {
  return {
    length: password.length >= 10,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    digit: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
  };
}

export function passwordAcceptable(password: string): boolean {
  return password.length <= 128 && Object.values(passwordChecks(password)).every(Boolean);
}
