"use client";

import { type FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LogInIcon } from "lucide-react";

import { donorRequest, failureText } from "@/components/account/donor-api";
import { Card, Field, Notice, PasswordInput, PrimaryButton, TextInput } from "@/components/account/ui";
import { LocalizedLink, useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { toAsciiNumber } from "@/lib/i18n/digits";

type Strings = Dictionary["account"];

/** Messages other donor pages send along when they send the donor here. */
const NOTICES = { created: "created", reset: "passwordChanged", ended: "ended" } as const;

/** Donor sign-in with phone and password. Strings come from the page: `t={account}`. */
export function SignInForm({ t }: { t: Strings }) {
  const { href } = useI18n();
  const router = useRouter();
  const notice = useSearchParams().get("notice");
  const noticeKey = notice && notice in NOTICES ? NOTICES[notice as keyof typeof NOTICES] : null;
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const result = await donorRequest<{ signedIn: boolean }>("auth/sign-in", {
      method: "POST",
      body: { phone: toAsciiNumber(phone.trim()), password },
    });
    if (result.ok) {
      router.replace(href("/account"));
      return;
    }
    setError(failureText(t.errors, result));
    setBusy(false);
  }

  const s = t.signIn;
  return (
    <div className="mx-auto max-w-md">
      <Card>
        <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          {noticeKey ? <Notice tone={noticeKey === "ended" ? "info" : "success"}>{s[noticeKey]}</Notice> : null}
          <Field label={s.phone}>
            {(id) => (
              <TextInput
                id={id}
                type="tel"
                inputMode="tel"
                autoComplete="username"
                placeholder={s.phonePlaceholder}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                dir="ltr"
                required
              />
            )}
          </Field>
          <Field label={s.password}>
            {(id) => (
              <PasswordInput
                id={id}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                labels={t.password}
                required
              />
            )}
          </Field>
          <div aria-live="polite">{error ? <Notice tone="error">{error}</Notice> : null}</div>
          <PrimaryButton type="submit" disabled={busy || !phone.trim() || !password}>
            <LogInIcon className="h-4 w-4" aria-hidden="true" />
            {busy ? s.submitting : s.submit}
          </PrimaryButton>
          <LocalizedLink href="/account/forgot-password" className="text-center text-sm text-brand hover:underline">
            {s.forgot}
          </LocalizedLink>
        </form>
      </Card>
      <p className="mt-6 text-center text-sm text-muted-ink">
        {s.noAccount}{" "}
        <LocalizedLink href="/account/sign-up" className="font-medium text-brand hover:underline">
          {s.signUp}
        </LocalizedLink>
      </p>
      <p className="mt-2 text-center text-xs text-muted-ink">{s.staffNote}</p>
    </div>
  );
}
