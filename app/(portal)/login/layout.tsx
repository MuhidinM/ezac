import type { ReactNode } from "react";

/**
 * Staff sign-in and the temporary-password change are English for everyone:
 * nobody's profile language is known before signing in, and a signed-out
 * browser may still carry the last user's portal language (Arabic sets the
 * page right-to-left). This keeps their text and direction English and
 * left-to-right whatever the root layout chose.
 */
export default function LoginLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div lang="en" dir="ltr" className="contents">
      {children}
    </div>
  );
}
