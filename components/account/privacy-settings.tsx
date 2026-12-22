"use client";

import { type FormEvent, useMemo, useState } from "react";
import { ShieldCheckIcon, Trash2Icon } from "lucide-react";

import { donorRequest, failureText, useDonorResource } from "@/components/account/donor-api";
import { type Consent, formatters } from "@/components/account/types";
import { Card, Field, Notice, PasswordInput, PrimaryButton, SecondaryButton } from "@/components/account/ui";
import { LocalizedLink, useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { format } from "@/lib/i18n/messages";

type Deleted = { deletionRequestedAt: string | null; deletesAt: string | null };

/**
 * Privacy notice consent (GET/PUT /bff/donor/me/consent) and account deletion
 * (DELETE /bff/donor/me with the password). Deletion asks twice, then shows
 * the date the account is removed for good (`deletesAt`).
 */
export function PrivacySettings({
  t,
  onSessionEnded,
  onDeleted,
}: {
  t: Dictionary["account"];
  onSessionEnded: () => void;
  onDeleted: (deletesAt: string | null) => void;
}) {
  const { intlLocale } = useI18n();
  const p = t.privacy;
  const d = t.deletion;
  const fmt = useMemo(() => formatters(intlLocale), [intlLocale]);
  const consent = useDonorResource<Consent>("me/consent", onSessionEnded);
  const [saved, setSaved] = useState<Consent | null>(null);
  const [saving, setSaving] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const [password, setPassword] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const current = saved ?? consent.data ?? null;
  const outdated =
    !!current?.accepted &&
    !!current.currentNoticeVersion &&
    !!current.privacyNoticeVersion &&
    current.currentNoticeVersion !== current.privacyNoticeVersion;

  async function setConsent(accepted: boolean) {
    setSaving(true);
    setConsentError(null);
    const result = await donorRequest<Consent>("me/consent", {
      method: "PUT",
      // The current notice: the service fills in its version when none is sent.
      body: { accepted },
    });
    setSaving(false);
    if (!result.ok) {
      if (result.status === 401) return onSessionEnded();
      return setConsentError(failureText(t.errors, result));
    }
    setSaved(result.data);
  }

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    const result = await donorRequest<Deleted>("me", { method: "DELETE", body: { password } });
    setDeleting(false);
    if (!result.ok) {
      if (result.status === 401) return onSessionEnded();
      return setDeleteError(failureText(t.errors, result));
    }
    setPassword("");
    onDeleted(result.data?.deletesAt ?? null);
  }

  return (
    <Card id="privacy" title={p.title} intro={p.intro}>
      <div className="space-y-3">
        {consent.loading ? <p className="text-sm text-muted-ink">{t.dashboard.loading}</p> : null}
        {consent.failure && consent.failure.status !== 401 ? (
          <Notice tone="error">{failureText(t.errors, consent.failure)}</Notice>
        ) : null}
        {current ? (
          <p className="flex items-start gap-2 text-sm text-navy">
            <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
            <span>
              {current.accepted
                ? format(p.accepted, {
                    version: current.privacyNoticeVersion ?? "—",
                    date: fmt.date(current.recordedAt) ?? "—",
                  })
                : p.notAccepted}
            </span>
          </p>
        ) : null}
        {outdated ? <Notice tone="info">{format(p.newVersion, { version: current?.currentNoticeVersion ?? "" })}</Notice> : null}
        {current ? (
          <div className="flex flex-wrap items-center gap-3">
            {!current.accepted || outdated ? (
              <PrimaryButton type="button" onClick={() => setConsent(true)} disabled={saving}>
                {saving ? p.saving : p.accept}
              </PrimaryButton>
            ) : (
              <SecondaryButton type="button" onClick={() => setConsent(false)} disabled={saving}>
                {saving ? p.saving : p.withdraw}
              </SecondaryButton>
            )}
            <LocalizedLink href="/privacy" className="text-sm text-brand hover:underline">
              {p.readNotice}
            </LocalizedLink>
          </div>
        ) : null}
        <div aria-live="polite">{consentError ? <Notice tone="error">{consentError}</Notice> : null}</div>
      </div>

      <div className="mt-8 border-t border-black/5 pt-6">
        <h3 className="text-base font-semibold text-navy">{d.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-ink">{d.intro}</p>
        <form method="post" onSubmit={remove} className="mt-4 flex flex-col gap-3 sm:max-w-sm" noValidate>
          <Field label={d.password}>
            {(id) => (
              <PasswordInput
                id={id}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setConfirming(false);
                }}
                labels={t.password}
                maxLength={128}
                required
              />
            )}
          </Field>
          <div aria-live="polite">{deleteError ? <Notice tone="error">{deleteError}</Notice> : null}</div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={deleting || !password}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent-ink px-6 text-sm font-medium text-white transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink focus-visible:ring-offset-2 disabled:opacity-60"
            >
              <Trash2Icon className="h-4 w-4" aria-hidden="true" />
              {deleting ? d.deleting : confirming ? d.confirmAgain : d.confirm}
            </button>
            {confirming && !deleting ? (
              <SecondaryButton type="button" onClick={() => setConfirming(false)}>
                {d.cancel}
              </SecondaryButton>
            ) : null}
          </div>
        </form>
      </div>
    </Card>
  );
}
