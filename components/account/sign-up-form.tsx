"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareIcon, UserPlusIcon } from "lucide-react";

import { donorRequest, failureText } from "@/components/account/donor-api";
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

/** What the BFF passes on about a pending sign-up or reset (lib/account/bff.ts challengeView). */
export type Challenge = {
  id: string | null;
  phone: string | null;
  resendsLeft: number | null;
};

/**
 * Donor sign-up in two steps: name and phone (the service texts a code),
 * then the code and a password, which creates the DONOR account and signs
 * it in. The first step answers the same for a phone that already has an
 * account, so this page can't be used to find out who is registered.
 */
export function SignUpForm({ t }: { t: Strings }) {
  const { href, locale } = useI18n();
  const router = useRouter();
  const s = t.signUp;
  const [fullName, setFullName] = useState("");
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
    if (fullName.trim().length < 2) return setError(t.errors.nameRequired);
    if (!isValidEthiopianPhone(number)) return setError(t.errors.invalidPhone);
    setBusy(true);
    const result = await donorRequest<Challenge>("auth/sign-up", {
      method: "POST",
      body: { fullName: fullName.trim(), phone: number, locale },
    });
    setBusy(false);
    if (!result.ok || !result.data?.id) return setError(result.ok ? t.errors.generic : failureText(t.errors, result));
    setChallenge(result.data);
    setInfo(null);
  }

  async function resend() {
    if (!challenge?.id) return;
    setError(null);
    setBusy(true);
    const result = await donorRequest<Challenge>(`auth/sign-up/${encodeURIComponent(challenge.id)}/resend`, {
      method: "POST",
    });
    setBusy(false);
    if (!result.ok) return setError(failureText(t.errors, result));
    setChallenge({ ...challenge, ...result.data, id: challenge.id });
    setInfo(s.resent);
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!challenge?.id) return;
    setError(null);
    setInfo(null);
    const problem = passwordProblem(password);
    if (problem) return setError(problem === "common" ? t.errors.commonPassword : t.errors.weakPassword);
    if (password !== confirm) return setError(t.password.mismatch);
    setBusy(true);
    const result = await donorRequest<{ signedIn: boolean }>(`auth/sign-up/${encodeURIComponent(challenge.id)}/verify`, {
      method: "POST",
      body: { otp: toAsciiNumber(code.trim()), password },
    });
    if (result.ok) {
      router.replace(result.data?.signedIn ? href("/account") : href("/account/sign-in?notice=created"));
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
            <Field label={s.fullName}>
              {(id) => (
                <TextInput
                  id={id}
                  autoComplete="name"
                  value={fullName}
                  maxLength={160}
                  onChange={(event) => setFullName(event.target.value)}
                  required
                />
              )}
            </Field>
            <Field label={s.phone} hint={s.phoneHint}>
              {(id, hint) => (
                <TextInput
                  id={id}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder={t.signIn.phonePlaceholder}
                  aria-describedby={hint}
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
            <p className="text-center text-xs text-muted-ink">
              {s.consentNote}{" "}
              <LocalizedLink href="/privacy" className="text-brand hover:underline">
                {s.privacyLink}
              </LocalizedLink>
            </p>
          </form>
        ) : (
          <form method="post" onSubmit={verify} className="flex flex-col gap-4" noValidate>
            <Notice tone="info">
              {format(s.codeSent, { phone: "⁦" + (challenge.phone ?? phone) + "⁩" })}
            </Notice>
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
            <Field label={s.password}>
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
              <UserPlusIcon className="h-4 w-4" aria-hidden="true" />
              {busy ? s.creating : s.create}
            </PrimaryButton>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SecondaryButton type="button" onClick={resend} disabled={busy || challenge.resendsLeft === 0}>
                {s.resend}
              </SecondaryButton>
              {challenge.resendsLeft !== null ? (
                <span className="text-xs text-muted-ink">{format(s.resendsLeft, { n: challenge.resendsLeft })}</span>
              ) : null}
            </div>
            <button
              type="button"
              className="text-sm text-brand hover:underline"
              onClick={() => {
                setChallenge(null);
                setCode("");
                setError(null);
                setInfo(null);
              }}
            >
              {s.changePhone}
            </button>
          </form>
        )}
      </Card>
      <p className="mt-6 text-center text-sm text-muted-ink">
        {s.haveAccount}{" "}
        <LocalizedLink href="/account/sign-in" className="font-medium text-brand hover:underline">
          {s.signIn}
        </LocalizedLink>
      </p>
    </div>
  );
}
