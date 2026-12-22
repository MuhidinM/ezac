"use client";

import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import QRCode from "qrcode";
import {
  CheckCircle2Icon,
  CopyIcon,
  DownloadIcon,
  RefreshCwIcon,
  SmartphoneIcon,
  TimerIcon,
} from "lucide-react";

import {
  Field,
  Notice,
  PrimaryButton,
  SecondaryButton,
  TextInput,
} from "@/components/account/ui";
import { bffFetch } from "@/lib/api/bff-fetch";
import { copyToClipboard } from "@/lib/clipboard";
import { useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { format } from "@/lib/i18n/messages";
import {
  type GivingKind,
  LATE_CHECK_MS,
  checkPayAmount,
  type QrPayment,
} from "@/lib/zakat/guest-payment";

type Strings = Dictionary["giving"]["pay"]["qr"];
type Payment = QrPayment & {
  claim?: { paymentId: string; paymentToken: string };
};
type Answer =
  | { ok: true; status: number; data: Payment | null }
  | { ok: false; status: number; code: string | null; message: string | null };

/** How often an open QR asks whether the bank has reported it paid. */
const POLL_MS = 10_000;

async function call(
  path: string,
  method: "GET" | "POST",
  body?: unknown,
): Promise<Answer> {
  try {
    const response = await bffFetch(`/bff/zakat/pay${path}`, {
      method,
      headers:
        body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (response.status === 204) return { ok: true, status: 204, data: null };
    const json: unknown = await response.json().catch(() => null);
    const record =
      json && typeof json === "object" ? (json as Record<string, unknown>) : {};
    if (response.ok && record.success === true)
      return {
        ok: true,
        status: response.status,
        data: (record.data as Payment) ?? null,
      };
    return {
      ok: false,
      status: response.status,
      code: typeof record.code === "string" ? record.code : null,
      message: typeof record.message === "string" ? record.message : null,
    };
  } catch {
    return { ok: false, status: 0, code: "NETWORK", message: null };
  }
}

function errorText(t: Strings, answer: Extract<Answer, { ok: false }>): string {
  switch (answer.code) {
    case "NETWORK":
      return t.errors.network;
    case "AMOUNT_TOO_SMALL":
      return t.errors.amount;
    case "AMOUNT_TOO_LARGE":
      return t.errors.amountLarge;
    case "AMOUNT_INVALID":
      return t.errors.amountInvalid;
    case "INVALID_NAME":
      return t.errors.name;
    case "INVALID_PHONE":
      return t.errors.phone;
    case "QR_LIMIT":
    case "CHECK_LIMIT":
      return t.errors.limit;
    case "NO_PAYMENT":
      return t.errors.gone;
  }
  // payment-service's own 4xx reasons are written for the payer; 5xx text stays generic.
  return answer.status >= 400 && answer.status < 500 && answer.message
    ? answer.message
    : t.errors.generic;
}

/** sessionStorage: which flow made the open QR. Unreadable storage means no resume, never a wrong QR. */
const FLOW_KEY = "ezac-qr-flow";

function readFlow(paymentId: string): string | null {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(FLOW_KEY) ?? "null") as { paymentId?: string; flow?: string } | null;
    return saved?.paymentId === paymentId && typeof saved.flow === "string" ? saved.flow : null;
  } catch {
    return null;
  }
}

function saveFlow(paymentId: string, flow: string) {
  try {
    window.sessionStorage.setItem(FLOW_KEY, JSON.stringify({ paymentId, flow }));
  } catch {
    // Private mode: a reload shows the form again.
  }
}

function newKey(): string {
  return crypto.randomUUID();
}

/**
 * Pay Zakat by QR on the website, as the app does (QR_PAYMENT_GUIDE.md): the
 * payments service makes the EthQR string for the amount, this draws it
 * black on white with a 4-module quiet zone at level L, shows the deadline,
 * asks the bank on "I have paid" and every 10 seconds while open, and shows
 * the certificate once the payment is matched. A reload shows the same QR
 * (the BFF keeps the payment in an httpOnly cookie).
 *
 * `lockedAmount` comes from the Zakat calculator: the amount is shown, not
 * edited (to change it, recalculate). Without it (Donate, causes) the
 * visitor types the amount and, when `kinds` has two, picks Zakat or Sadaqah.
 */
export function PayByQr({
  t,
  lockedAmount = null,
  kinds = ["zakat"],
  cause = null,
  recalculateHref,
  verifyHref,
  appUrl,
}: {
  t: Strings;
  lockedAmount?: number | null;
  kinds?: GivingKind[];
  cause?: { id: string; title: string } | null;
  recalculateHref: string;
  verifyHref: string;
  appUrl: string;
}) {
  // Which flow this form is: a QR resumes on reload only in the flow that made it,
  // so Donate never shows the QR of an earlier Zakat calculation, and back.
  const flow = lockedAmount !== null ? `zakat:${lockedAmount}` : `open:${cause?.id ?? "general"}`;
  const [kind, setKind] = useState<GivingKind>(kinds[0] ?? "zakat");
  const { intlLocale } = useI18n();
  const [amountText, setAmountText] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [payment, setPayment] = useState<Payment | null>(null);
  const [busy, setBusy] = useState<"create" | "check" | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<{ payload: string; url: string | null } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  // One key per attempt: a retry after a lost answer reuses it, so it can't make two payments.
  const keyRef = useRef<string | null>(null);

  const money = useCallback(
    (value: number) =>
      format(t.amount, {
        amount: new Intl.NumberFormat(intlLocale, {
          maximumFractionDigits: 2,
          minimumFractionDigits: 0,
        }).format(value),
      }),
    [intlLocale, t.amount],
  );

  // A QR this flow made (a reload, or back from the bank app) comes back as it was.
  useEffect(() => {
    let cancelled = false;
    void call("", "GET").then((answer) => {
      if (cancelled || !answer.ok || !answer.data) return;
      const open = answer.data;
      if (readFlow(open.paymentId) !== flow) return;
      if (lockedAmount !== null && open.amountEtb !== lockedAmount) return;
      setPayment(open);
    });
    return () => {
      cancelled = true;
    };
  }, [flow, lockedAmount]);

  // Draw the EthQR string exactly as received; the PNG is only a fallback.
  const payload = payment?.qrPayload ?? null;
  useEffect(() => {
    if (!payload) return;
    let cancelled = false;
    QRCode.toDataURL(payload, {
      errorCorrectionLevel: "L",
      margin: 4,
      width: 800,
      color: { dark: "#000000", light: "#ffffff" },
    }).then(
      (url) => {
        if (!cancelled) setDrawn({ payload, url });
      },
      () => {
        if (!cancelled) setDrawn({ payload, url: null });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [payload]);
  const fallbackImage = payment?.qrImageBase64
    ? `data:image/png;base64,${payment.qrImageBase64}`
    : null;
  const qrImage =
    payload === null
      ? fallbackImage
      : drawn?.payload === payload
        ? (drawn.url ?? fallbackImage)
        : null;

  const expiresAt = payment?.expiresAt
    ? Date.parse(payment.expiresAt)
    : Number.NaN;
  const open =
    payment !== null &&
    (payment.status === "pending" || payment.status === "expired");
  const expired =
    open &&
    (payment.status === "expired" ||
      (Number.isFinite(expiresAt) && now >= expiresAt));
  const lateWindowOver =
    expired && Number.isFinite(expiresAt) && now >= expiresAt + LATE_CHECK_MS;

  // The countdown.
  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  // While the QR can be paid, ask every 10 seconds (payment-service checks with EthQR itself).
  useEffect(() => {
    if (!open || expired) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void call("", "GET").then((answer) => {
        if (
          answer.ok &&
          answer.data &&
          answer.data.paymentId === payment?.paymentId
        )
          setPayment(answer.data);
      });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [open, expired, payment?.paymentId]);

  async function create(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setError(null);
    setNotice(null);
    let amountEtb = lockedAmount;
    if (amountEtb === null) {
      const checked = checkPayAmount(amountText);
      if (!checked.ok) {
        return setError(
          checked.problem === "large"
            ? t.errors.amountLarge
            : checked.problem === "small"
              ? t.errors.amount
              : t.errors.amountInvalid,
        );
      }
      amountEtb = checked.amount;
    }
    if (fullName.trim().length < 2) return setError(t.errors.name);
    keyRef.current ??= newKey();
    setBusy("create");
    const answer = await call("", "POST", {
      amountEtb,
      purpose: lockedAmount === null ? kind : "zakat",
      ...(cause ? { causeId: cause.id } : {}),
      fullName: fullName.trim(),
      phone: phone.trim(),
      idempotencyKey: keyRef.current,
    });
    setBusy(null);
    // A network failure keeps the key, so trying again can't make a second payment.
    if (!answer.ok) return setError(errorText(t, answer));
    keyRef.current = null;
    setNow(Date.now());
    if (answer.data) saveFlow(answer.data.paymentId, flow);
    setPayment(answer.data);
  }

  async function check() {
    setError(null);
    setNotice(null);
    setBusy("check");
    const answer = await call("/check", "POST");
    setBusy(null);
    if (!answer.ok) return setError(errorText(t, answer));
    if (answer.data) {
      setPayment(answer.data);
      if (answer.data.status === "pending" || answer.data.status === "expired")
        setNotice(t.notYet);
    }
  }

  /**
   * Cancel the open QR and go back to the form. On Donate and causes the
   * amount comes back filled in, ready to change.
   */
  async function startOver() {
    const previous = payment;
    setError(null);
    setNotice(null);
    setBusy("new");
    const answer = await call("/cancel", "POST");
    setBusy(null);
    // 409: the bank already took it, so it can't be cancelled. Ask instead.
    if (!answer.ok && answer.status === 409) return check();
    if (!answer.ok && answer.code === "NETWORK")
      return setError(t.errors.network);
    setPayment(null);
    keyRef.current = null;
    if (previous && lockedAmount === null && previous.amountEtb !== null) {
      setAmountText(String(previous.amountEtb));
    }
    if (previous?.status === "pending") setNotice(t.oldCancelled);
  }

  async function copyClaim(code: string) {
    if (await copyToClipboard(code)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  }

  const left = Number.isFinite(expiresAt) ? Math.max(0, expiresAt - now) : null;
  const clock =
    left === null
      ? null
      : `${Math.floor(left / 60_000)}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, "0")}`;
  const deadline = Number.isFinite(expiresAt)
    ? new Intl.DateTimeFormat(intlLocale, { timeStyle: "short" }).format(
        new Date(expiresAt),
      )
    : null;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.15fr_1fr]">
      <section className="card-raised p-6 sm:p-8" aria-live="polite">
        {payment?.status === "succeeded" ? (
          <div className="flex flex-col gap-5">
            <CheckCircle2Icon
              className="h-10 w-10 text-brand"
              aria-hidden="true"
            />
            <div>
              <h2 className="font-serif-display text-3xl tracking-[-0.5px] text-navy">
                {t.successTitle}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-ink">
                {format(t.successBody, {
                  amount:
                    payment.amountEtb === null ? "" : money(payment.amountEtb),
                })}
              </p>
            </div>
            {payment.certificateId ? (
              <div className="rounded-2xl bg-brand/[0.06] p-5">
                <p className="text-xs uppercase tracking-[0.2em] text-muted-ink rtl:tracking-normal">
                  {t.certificate}
                </p>
                <p className="mt-1 font-mono text-xl text-navy" dir="ltr">
                  {payment.certificateId}
                </p>
                <a
                  href={verifyHref}
                  className="mt-3 inline-block text-sm font-medium text-brand underline underline-offset-4"
                >
                  {t.verify}
                </a>
              </div>
            ) : null}
            {payment.claim ? (
              <div className="rounded-2xl border border-black/10 p-5">
                <p className="text-sm font-semibold text-navy">
                  {t.claimTitle}
                </p>
                <p className="mt-1 text-sm text-muted-ink">{t.claimBody}</p>
                <div className="mt-3 flex items-center gap-2">
                  <code
                    className="min-w-0 flex-1 break-all rounded-xl bg-black/[0.04] px-3 py-2 text-xs text-navy"
                    dir="ltr"
                  >
                    {`${payment.claim.paymentId} ${payment.claim.paymentToken}`}
                  </code>
                  <SecondaryButton
                    type="button"
                    onClick={() =>
                      copyClaim(
                        `${payment.claim!.paymentId} ${payment.claim!.paymentToken}`,
                      )
                    }
                  >
                    <CopyIcon className="h-4 w-4" aria-hidden="true" />
                    {copied ? t.copied : t.copy}
                  </SecondaryButton>
                </div>
              </div>
            ) : null}
          </div>
        ) : open ? (
          <div className="flex flex-col items-center gap-5 text-center">
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-muted-ink rtl:tracking-normal">
                {t.scanTitle}
              </p>
              {cause ? <p className="mt-1 text-sm text-navy">{cause.title}</p> : null}
              <p
                className="mt-1 font-serif-display text-4xl tracking-[-1px] text-navy"
                dir="ltr"
              >
                {payment.amountEtb === null ? "" : money(payment.amountEtb)}
              </p>
            </div>
            {/* Always black on opaque white, whatever the theme: bank scanners need it. */}
            <div
              className={`rounded-2xl bg-white p-3 ring-1 ring-black/10 ${expired ? "opacity-30" : ""}`}
            >
              {qrImage ? (
                // eslint-disable-next-line @next/next/no-img-element -- a data: URL drawn in the browser
                <img
                  src={qrImage}
                  width={280}
                  height={280}
                  alt={format(t.qrAlt, {
                    amount:
                      payment.amountEtb === null
                        ? ""
                        : money(payment.amountEtb),
                  })}
                  className="h-[280px] w-[280px] [image-rendering:pixelated]"
                />
              ) : (
                <div className="h-[280px] w-[280px] animate-pulse rounded-xl bg-black/[0.04]" />
              )}
            </div>
            {expired ? (
              <Notice tone="info">
                {lateWindowOver ? t.failed : t.expired}
              </Notice>
            ) : (
              <p className="inline-flex items-center gap-2 text-sm text-navy">
                <TimerIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                {deadline ? format(t.validUntil, { time: deadline }) : null}
                {clock ? (
                  <span className="text-muted-ink">
                    · {format(t.timeLeft, { time: clock })}
                  </span>
                ) : null}
              </p>
            )}
            <dl className="text-sm">
              <dt className="inline text-muted-ink">{t.reference}: </dt>
              <dd className="inline font-mono text-navy" dir="ltr">
                {payment.paymentId}
              </dd>
            </dl>
            {notice ? <Notice tone="info">{notice}</Notice> : null}
            {error ? <Notice tone="error">{error}</Notice> : null}
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
              {!lateWindowOver ? (
                <PrimaryButton
                  type="button"
                  onClick={check}
                  disabled={busy !== null}
                >
                  {busy === "check" ? t.checking : t.paid}
                </PrimaryButton>
              ) : null}
              <SecondaryButton
                type="button"
                onClick={startOver}
                disabled={busy !== null}
              >
                <RefreshCwIcon className="h-4 w-4" aria-hidden="true" />
                {lockedAmount === null ? t.changeAmount : t.newQr}
              </SecondaryButton>
            </div>
            {qrImage && !expired ? (
              <a
                href={qrImage}
                download={`zakat-qr-${payment.paymentId}.png`}
                className="inline-flex items-center gap-2 text-sm font-medium text-brand underline underline-offset-4"
              >
                <DownloadIcon className="h-4 w-4" aria-hidden="true" />
                {t.save}
              </a>
            ) : null}
            <p className="max-w-sm text-xs leading-relaxed text-muted-ink">
              {format(t.scanBody, {
                amount:
                  payment.amountEtb === null ? "" : money(payment.amountEtb),
              })}
            </p>
          </div>
        ) : (
          <form method="post" onSubmit={create} className="flex flex-col gap-4" noValidate>
            {payment &&
            (payment.status === "failed" || payment.status === "cancelled") ? (
              <Notice tone="info">{t.failed}</Notice>
            ) : null}
            {notice ? <Notice tone="info">{notice}</Notice> : null}
            {cause ? (
              <p className="rounded-xl bg-brand/[0.06] px-4 py-3 text-sm text-navy">
                <span className="text-muted-ink">{t.causeLabel} </span>
                <span className="font-medium">{cause.title}</span>
              </p>
            ) : null}
            {lockedAmount !== null ? (
              // From the calculator: the amount is the result, not a field to edit.
              <div className="rounded-2xl bg-black/[0.03] p-5">
                <p className="text-xs uppercase tracking-[0.2em] text-muted-ink rtl:tracking-normal">
                  {t.zakatDue}
                </p>
                <p className="mt-1 font-serif-display text-4xl tracking-[-1px] text-navy" dir="ltr">
                  {money(lockedAmount)}
                </p>
                <p className="mt-2 text-xs text-muted-ink">
                  {t.fromCalculator}{" "}
                  <a href={recalculateHref} className="font-medium text-brand underline underline-offset-4">
                    {t.recalculate}
                  </a>
                </p>
              </div>
            ) : (
              <>
                {kinds.length > 1 ? (
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium text-navy">{t.kindLabel}</legend>
                    <div className="flex flex-wrap gap-2">
                      {kinds.map((value) => (
                        <label
                          key={value}
                          className={`cursor-pointer rounded-full border px-5 py-2.5 text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand ${
                            kind === value
                              ? "border-brand bg-brand text-white"
                              : "border-black/10 bg-white text-navy hover:border-brand/40"
                          }`}
                        >
                          <input
                            type="radio"
                            name="giving-kind"
                            value={value}
                            checked={kind === value}
                            onChange={() => {
                              setKind(value);
                              keyRef.current = null;
                            }}
                            className="sr-only"
                          />
                          {t.kinds[value]}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : null}
                <Field label={t.amountLabel} hint={t.amountHint}>
                  {(id, describedBy) => (
                    <TextInput
                      id={id}
                      aria-describedby={describedBy}
                      inputMode="decimal"
                      autoComplete="off"
                      value={amountText}
                      onChange={(event) => {
                        setAmountText(event.target.value);
                        keyRef.current = null;
                      }}
                      dir="ltr"
                      required
                    />
                  )}
                </Field>
              </>
            )}
            <Field label={t.nameLabel} hint={t.nameHint}>
              {(id, describedBy) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  autoComplete="name"
                  value={fullName}
                  maxLength={160}
                  onChange={(event) => {
                    setFullName(event.target.value);
                    keyRef.current = null;
                  }}
                  required
                />
              )}
            </Field>
            <Field label={t.phoneLabel} hint={t.phoneHint}>
              {(id, describedBy) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={phone}
                  maxLength={20}
                  onChange={(event) => {
                    setPhone(event.target.value);
                    keyRef.current = null;
                  }}
                  dir="ltr"
                />
              )}
            </Field>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <PrimaryButton
              type="submit"
              disabled={busy !== null}
              className="mt-1 h-12"
            >
              {busy === "create" ? t.making : t.make}
            </PrimaryButton>
          </form>
        )}
      </section>

      <aside className="flex flex-col gap-6">
        <div className="card p-6 sm:p-8">
          <h2 className="font-serif-display text-2xl tracking-[-0.5px] text-navy">
            {t.next.title}
          </h2>
          <ol className="mt-4 space-y-3">
            {t.next.items.map((item, index) => (
              <li
                key={item}
                className="flex gap-3 text-sm leading-relaxed text-muted-ink"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-semibold text-brand">
                  {index + 1}
                </span>
                {item}
              </li>
            ))}
          </ol>
        </div>
        <div className="card flex items-start gap-4 p-6">
          <SmartphoneIcon
            className="mt-0.5 h-6 w-6 shrink-0 text-brand"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-base font-semibold text-navy">{t.appTitle}</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-ink">
              {t.appBody}
            </p>
            <a
              href={appUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-brand underline underline-offset-4"
            >
              <DownloadIcon className="h-4 w-4" aria-hidden="true" />
              {t.appLink}
            </a>
          </div>
        </div>
      </aside>
    </div>
  );
}
