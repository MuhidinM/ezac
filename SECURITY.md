# Security policy

This repository is the website of the Ethiopian Zakat & Awqaf Commission and its staff portal. It handles staff
sign-in, household records, bank details and payouts, so please report problems privately.

## Reporting a vulnerability

> **TODO (Commission):** name the security contact and a private channel (an email address or form the Commission
> controls), and the response times you commit to.

- **Contact:** TODO
- **Do not** open a public issue, pull request or discussion for a security problem.
- Include: the address or screen, what you did, what happened, and what an attacker could gain. Screenshots or a
  request/response help. Leave out real household or payment data; describe it instead.
- Please give us time to fix the problem before you tell anyone else.

## Scope

In scope: the public site, the staff portal (`/dashboard`, `/login`) and this app's API under `/bff`.

The gateway, Keycloak and the services behind them are run by the backend team. Report problems there to the same
contact; we pass them on.

Out of scope: attacks that need a compromised staff device or account, denial of service by volume, and findings from
automated scanners without a demonstrated impact.

## Supported versions

Only what is deployed from `master`. There are no older releases to patch.

## How the app protects itself

For reviewers. Details are in README.md, "Architecture".

- **Sessions:** the gateway's tokens are kept in httpOnly, SameSite=Lax cookies (Secure in production). The browser
  never sees them and never calls the gateway directly.
- **Session time limits:** the server ends a staff session 22 minutes after its last request (the 15 idle minutes of the
  on-screen timer, plus the time between its calls), a donor session after 60 minutes, and both 10 hours after sign-in.
  The times are in a signed HttpOnly cookie tied to that session (`lib/auth/session-clock.ts`), checked in `proxy.ts` and
  on every `/bff` call; an expired session is also ended at the auth service. `ezac_last_activity` in Local Storage only
  drives the on-screen warning and is removed at sign-out. Nothing on the server reads it.
- **Access:** every `/bff` route checks the session and role before calling the gateway, which checks them again.
  Routes that call a public gateway endpoint on behalf of staff first confirm the token with the gateway.
- **Cross-site requests:** every `/bff` write must carry a CSRF token: 32 random bytes in an HttpOnly, SameSite=Strict
  cookie (`__Host-ezac_csrf`) that our pages read from `GET /bff/csrf` and repeat in the `x-csrf-token` header
  (`lib/auth/csrf.ts`). It changes at sign-in and sign-out. Writes whose Origin or `Sec-Fetch-Site` names another site
  are refused as well (`proxy.ts`). The only writes without a token are the two report sinks (`/bff/csp-report`,
  `/bff/client-error`), which use no session, and the loopback-only `/bff/internal/expire-public`. No GET changes data.
- **Critical actions:** changing a password and deleting a donor account ask for the current password again. Payouts do
  not (they have a separate prepare and confirm step).
- **Sign-in:** wrong passwords are limited for staff and donors alike (`lib/auth/rate-limit.ts`): 5 per account and
  address and 30 per address in 15 minutes, and 10 per account from anywhere in an hour. Each time a limit is reached
  again the wait doubles, up to one hour; it always ends by itself. A browser that has signed in to the account before
  (a signed cookie, `lib/auth/device.ts`) has its own limit of 5, so an attacker can't lock the real user out of it.
  The counts are in memory and a restart clears them: Keycloak's brute-force detection must be on as well, since the
  gateway's login is reachable without this app. A temporary password must be changed before the portal opens.
- **New passwords:** at least 10 characters with upper and lower case, a digit and a symbol, and not a common one
  (`lib/registration/common-password.ts`), checked in the form and again in `/bff`. Passwords leaked elsewhere are not
  checked here.
- **Secrets in addresses:** forms use `method="post"`, so one sent before the page's scripts load keeps its fields out
  of the address. `/bff` answers 400 to a password, code or token in the query string, and a page address with one is
  redirected to the same page without it (`proxy.ts`).
- **Uploads and files:** request bodies are size-capped; served files that could run script are forced to download.
- **Headers:** a Content Security Policy (still partly report-only), frame blocking, HSTS and a Permissions-Policy
  (`next.config.ts`).
- **Logs:** no bodies, cookies, tokens or query strings; browser error reports are scrubbed of personal data before
  they are logged.
- **Dependencies:** pnpm with a frozen lockfile; install scripts run only for the packages allowed in
  `pnpm-workspace.yaml`; CI fails on high-severity advisories in production dependencies; Dependabot opens update
  pull requests weekly.
