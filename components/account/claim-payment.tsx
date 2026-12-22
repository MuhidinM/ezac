"use client";

import { type FormEvent, useState } from "react";
import { PlusIcon } from "lucide-react";

import { donorRequest, failureText } from "@/components/account/donor-api";
import { formatters } from "@/components/account/types";
import { Card, Field, Notice, PrimaryButton, TextInput } from "@/components/account/ui";
import { splitClaimCode } from "@/lib/account/claim";
import { isPublicId } from "@/lib/account/query";
import { useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { format } from "@/lib/i18n/messages";

type Claimed = { paymentId: string; status: string; amountEtb: number | null; certificateId: string | null };

/**
 * "Add an earlier payment": links a guest payment to this account with its
 * payment number and the guest payment token as proof (POST
 * /bff/donor/me/payments/claim). The app is to show both as one claim code on
 * the receipt (answers 5.1); pasting it into either field splits it.
 * `onClaimed` refreshes the history and totals.
 */
export function ClaimPayment({
  t,
  onClaimed,
  onSessionEnded,
}: {
  t: Dictionary["account"];
  onClaimed: () => void;
  onSessionEnded: () => void;
}) {
  const { intlLocale } = useI18n();
  const c = t.claim;
  const [paymentId, setPaymentId] = useState("");
  const [paymentToken, setPaymentToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  /** A whole claim code pasted or typed into either field fills both. */
  function change(field: "paymentId" | "paymentToken", value: string) {
    const parts = splitClaimCode(value);
    if (parts) {
      setPaymentId(parts.paymentId);
      setPaymentToken(parts.paymentToken);
    } else if (field === "paymentId") setPaymentId(value);
    else setPaymentToken(value);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setDone(null);
    const id = paymentId.trim();
    const token = paymentToken.trim();
    if (!isPublicId(id) || !token) return setError(t.errors.invalidRequest);
    setBusy(true);
    const result = await donorRequest<Claimed>("me/payments/claim", {
      method: "POST",
      body: { paymentId: id, paymentToken: token },
    });
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) return onSessionEnded();
      return setError(failureText(t.errors, result));
    }
    const amount = formatters(intlLocale).amount(result.data?.amountEtb) ?? "—";
    setDone(format(c.success, { id: result.data?.paymentId ?? id, amount }));
    setPaymentId("");
    setPaymentToken("");
    onClaimed();
  }

  return (
    <Card id="claim" title={c.title} intro={c.intro}>
      <p className="mb-2 text-sm text-muted-ink">{c.help}</p>
      <p className="mb-4 text-sm text-muted-ink">{c.coopAccount}</p>
      <form method="post" onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_1.5fr_auto]" noValidate>
        <Field label={c.paymentId}>
          {(id) => (
            <TextInput
              id={id}
              value={paymentId}
              onChange={(e) => change("paymentId", e.target.value)}
              placeholder={c.paymentIdPlaceholder}
              autoComplete="off"
              spellCheck={false}
              // Room for a whole pasted claim code, which is then split.
              maxLength={400}
              dir="ltr"
              className="font-mono"
            />
          )}
        </Field>
        <Field label={c.paymentToken}>
          {(id) => (
            <TextInput
              id={id}
              value={paymentToken}
              onChange={(e) => change("paymentToken", e.target.value)}
              autoComplete="off"
              spellCheck={false}
              maxLength={400}
              dir="ltr"
              className="font-mono"
            />
          )}
        </Field>
        <div className="flex items-end">
          <PrimaryButton type="submit" disabled={busy || !paymentId.trim() || !paymentToken.trim()}>
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            {busy ? c.submitting : c.submit}
          </PrimaryButton>
        </div>
      </form>
      <div className="mt-4" aria-live="polite">
        {error ? <Notice tone="error">{error}</Notice> : done ? <Notice tone="success">{done}</Notice> : null}
      </div>
    </Card>
  );
}
