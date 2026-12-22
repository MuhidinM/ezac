"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRoundIcon, MessageSquareIcon } from "lucide-react";

import { donorRequest, failureText } from "@/components/account/donor-api";
import type { Challenge } from "@/components/account/sign-up-form";
import {
  Card,
  Field,
  Notice,
  PasswordInput,
  PasswordRules,
  PrimaryButton,
  SecondaryButton,
  TextInput,
} from "@/components/account/ui";
import { passwordProblem } from "@/lib/account/password";
import { LocalizedLink, useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { toAsciiNumber } from "@/lib/i18n/digits";
import { format } from "@/lib/i18n/messages";
import { isValidEthiopianPhone } from "@/lib/registration/phone";

type Strings = Dictionary["account"];

/**
 * Forgotten password: the phone gets a code by SMS (the service answers the
 * same for every number), then the code and a new password end every
 * session and send the donor to sign in.
 */
export function PasswordResetForm({ t }: { t: Strings }) {
  const { href, locale } = useI18n();
  const router = useRouter();
  const s = t.reset;
  const [phone, setPhone] = useState("");
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const number = toAsciiNumber(phone.trim());
    if (!isValidEthiopianPhone(number)) return setError(t.errors.invalidPhone);
    setBusy(true);
    const result = await donorRequest<Challenge>("auth/password-reset", {
      method: "POST",
      body: { phone: number, locale },
    });
    setBusy(false);
    if (!result.ok || !result.data?.id) return setError(result.ok ? t.errors.generic : failureText(t.errors, result));
    setChallenge(result.data);
  }

  async function resend() {
    if (!challenge?.id) return;
    setError(null);
    setBusy(true);
    const result = await donorRequest<Challenge>(`auth/password-reset/${encodeURIComponent(challenge.id)}/resend`, {
      method: "POST",
    });
    setBusy(false);
    if (!result.ok) return setError(failureText(t.errors, result));
    setChallenge({ ...challenge, ...result.data, id: challenge.id });
    setInfo(s.resent);
  }

  async function confirmReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge?.id) return;
    setError(null);
    setInfo(null);
    const problem = passwordProblem(password);
    if (problem) return setError(problem === "common" ? t.errors.commonPassword : t.errors.weakPassword);
    if (password !== confirm) return setError(t.password.mismatch);
    setBusy(true);
    const result = await donorRequest(`auth/password-reset/${encodeURIComponent(challenge.id)}/confirm`, {
      method: "POST",
      body: { code: toAsciiNumber(code.trim()), newPassword: password },
    });
    if (result.ok) {
      router.replace(href("/account/sign-in?notice=reset"));
      return;
    }
    setBusy(false);
    setError(failureText(t.errors, result));
  }

  return (
    <div className="mx-auto max-w-md">
      <Card>
        {!challenge ? (
          <form method="post" onSubmit={start} className="flex flex-col gap-4" noValidate>
            <Field label={s.phone}>
              {(id) => (
                <TextInput
                  id={id}
                  type="tel"
                  inputMode="tel"
                  autoComplete="username"
                  placeholder={t.signIn.phonePlaceholder}
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  dir="ltr"
                  required
                />
              )}
            </Field>
            <div aria-live="polite">{error ? <Notice tone="error">{error}</Notice> : null}</div>
            <PrimaryButton type="submit" disabled={busy}>
              <MessageSquareIcon className="h-4 w-4" aria-hidden="true" />
              {busy ? s.sending : s.sendCode}
            </PrimaryButton>
          </form>
        ) : (
          <form method="post" onSubmit={confirmReset} className="flex flex-col gap-4" noValidate>
            <Notice tone="info">{format(s.codeSent, { phone: "⁦" + (challenge.phone ?? phone) + "⁩" })}</Notice>
            <Field label={s.code}>
              {(id) => (
                <TextInput
                  id={id}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  dir="ltr"
                  required
                />
              )}
            </Field>
            <Field label={s.newPassword}>
              {(id) => (
                <PasswordInput
                  id={id}
                  autoComplete="new-password"
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  labels={t.password}
                  required
                />
              )}
            </Field>
            <PasswordRules password={password} t={t.password} />
            <Field label={s.confirmPassword}>
              {(id) => (
                <PasswordInput
                  id={id}
                  autoComplete="new-password"
                  maxLength={128}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  labels={t.password}
                  required
                />
              )}
            </Field>
            <div aria-live="polite">
              {error ? <Notice tone="error">{error}</Notice> : info ? <Notice tone="success">{info}</Notice> : null}
            </div>
            <PrimaryButton type="submit" disabled={busy || !code.trim()}>
              <KeyRoundIcon className="h-4 w-4" aria-hidden="true" />
              {busy ? s.submitting : s.submit}
            </PrimaryButton>
            <SecondaryButton type="button" onClick={resend} disabled={busy || challenge.resendsLeft === 0}>
              {s.resend}
            </SecondaryButton>
          </form>
        )}
      </Card>
      <p className="mt-6 text-center text-sm">
        <LocalizedLink href="/account/sign-in" className="text-brand hover:underline">
          {s.backToSignIn}
        </LocalizedLink>
      </p>
    </div>
  );
}
