"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarIcon, DownloadIcon, LogOutIcon, ReceiptIcon, SigmaIcon } from "lucide-react";

import { BarList } from "@/components/charts/bar-list";
import { StatTile } from "@/components/charts/stat-tile";
import { ClaimPayment } from "@/components/account/claim-payment";
import { donorRequest, downloadDonorFile, failureText, useDonorResource } from "@/components/account/donor-api";
import { PaymentHistory } from "@/components/account/payment-history";
import { PrivacySettings } from "@/components/account/privacy-settings";
import { type CauseOption, type GivingSummary, formatters } from "@/components/account/types";
import { Card, Field, Notice, PrimaryButton, SecondaryButton, SelectInput } from "@/components/account/ui";
import { type Allocation, allocationLabel } from "@/lib/account/allocation";
import { currentHijriYear, hijriYearFromLabel, hijriYearOptions } from "@/lib/account/query";
import { LocalizedLink, useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { format } from "@/lib/i18n/messages";

type Strings = Dictionary["account"];
type Profile = { displayName: string | null; phone: string | null };

/**
 * The donor's account page: totals, payment history, where Zakat went, the
 * annual statement, adding an earlier payment, and privacy. Everything is
 * loaded in the browser from /bff/donor/*; the page HTML itself holds no
 * personal data. Without a donor session the donor is sent to sign in.
 */
export function DonorDashboard({ t, causes }: { t: Strings; causes: CauseOption[] }) {
  const { href, intlLocale, locale } = useI18n();
  const router = useRouter();
  const [deletesAt, setDeletesAt] = useState<string | null | undefined>(undefined);
  const [signingOut, setSigningOut] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const toSignIn = useCallback(() => router.replace(href("/account/sign-in?notice=ended")), [router, href]);
  // No donor session on arrival: just the sign-in page, without "your session has ended".
  const notSignedIn = useCallback(() => router.replace(href("/account/sign-in")), [router, href]);

  const session = useDonorResource<Profile>(deletesAt === undefined ? "auth/session" : null, notSignedIn);
  const signedIn = !!session.data;
  const summary = useDonorResource<GivingSummary>(signedIn ? "me/giving-summary" : null, toSignIn);
  const fmt = useMemo(() => formatters(intlLocale), [intlLocale]);

  // The statement and allocation pickers: the service's current year when known.
  const currentYear = hijriYearFromLabel(summary.data?.period?.label) ?? currentHijriYear();
  const years = hijriYearOptions(currentYear);

  async function signOut() {
    setSigningOut(true);
    await donorRequest("auth/sign-out", { method: "POST" });
    window.location.replace(href("/account/sign-in"));
  }

  if (deletesAt !== undefined) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <Notice tone="success">{format(t.deletion.done, { date: fmt.date(deletesAt) ?? "—" })}</Notice>
          <LocalizedLink href="/" className="mt-4 inline-block text-sm text-brand hover:underline">
            {t.deletion.home}
          </LocalizedLink>
        </Card>
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="mx-auto max-w-xl text-center" aria-live="polite">
        {session.failure && session.failure.status !== 401 ? (
          <Card>
            <Notice tone="error">{failureText(t.errors, session.failure)}</Notice>
            <SecondaryButton type="button" onClick={session.reload} className="mt-4">
              {t.dashboard.retry}
            </SecondaryButton>
          </Card>
        ) : (
          <p className="text-sm text-muted-ink">{t.dashboard.loading}</p>
        )}
      </div>
    );
  }

  const d = t.dashboard;
  const s = t.stats;
  const money = (value: number | null | undefined) => format(s.amount, { amount: fmt.amount(value ?? 0) ?? "0" });
  const data = summary.data;
  const name = session.data?.displayName || session.data?.phone || "";

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-lg text-navy">{name ? format(d.hello, { name }) : null}</p>
        <SecondaryButton type="button" onClick={signOut} disabled={signingOut}>
          <LogOutIcon className="h-4 w-4" aria-hidden="true" />
          {signingOut ? d.signingOut : d.signOut}
        </SecondaryButton>
      </div>

      <nav aria-label={d.sections} className="flex flex-wrap gap-2 text-sm">
        {(["history", "allocation", "statement", "claim", "privacy"] as const).map((key) => (
          <a key={key} href={`#${key}`} className="rounded-full border border-black/10 px-3 py-1 text-navy hover:border-brand/40">
            {d.nav[key]}
          </a>
        ))}
      </nav>

      <div className="grid gap-4 sm:grid-cols-3" aria-live="polite">
        <StatTile
          label={s.thisYear}
          icon={CalendarIcon}
          loading={summary.loading}
          value={data ? money(data.totalZakatPaidEtb + data.totalSadaqahEtb) : "—"}
          hint={
            data
              ? format(s.thisYearHint, {
                  period: data.period?.label ?? "",
                  zakat: money(data.totalZakatPaidEtb),
                  sadaqah: money(data.totalSadaqahEtb),
                })
              : undefined
          }
        />
        <StatTile
          label={s.allTime}
          icon={SigmaIcon}
          loading={summary.loading}
          value={data ? money(data.allTime.totalZakatPaidEtb + data.allTime.totalSadaqahEtb) : "—"}
          hint={
            data
              ? format(s.allTimeHint, { zakat: money(data.allTime.totalZakatPaidEtb), sadaqah: money(data.allTime.totalSadaqahEtb) })
              : undefined
          }
        />
        <StatTile
          label={s.payments}
          icon={ReceiptIcon}
          loading={summary.loading}
          value={data ? (fmt.amount(data.allTime.paymentsCount) ?? "0") : "—"}
          hint={data ? format(s.paymentsHint, { n: fmt.amount(data.paymentsCount) ?? "0" }) : undefined}
        />
      </div>
      {summary.failure && summary.failure.status !== 401 ? <Notice tone="error">{failureText(t.errors, summary.failure)}</Notice> : null}
      <p className="text-xs text-muted-ink">
        {s.cardNote} {d.howToAdd}
      </p>

      <PaymentHistory key={refresh} t={t} causes={causes} onSessionEnded={toSignIn} />
      <AllocationCard t={t} years={years} onSessionEnded={toSignIn} />
      <StatementCard t={t} years={years} locale={locale} onSessionEnded={toSignIn} />
      <ClaimPayment
        t={t}
        onClaimed={() => {
          // A fresh history list (back to page 1) and fresh totals.
          setRefresh((value) => value + 1);
          summary.reload();
        }}
        onSessionEnded={toSignIn}
      />
      <PrivacySettings t={t} onSessionEnded={toSignIn} onDeleted={(date) => setDeletesAt(date)} />
    </div>
  );
}

function YearSelect({
  label,
  option,
  years,
  value,
  onChange,
}: {
  label: string;
  option: string;
  years: number[];
  value: number | null;
  onChange: (year: number) => void;
}) {
  return (
    <Field label={label}>
      {(id) => (
        <SelectInput id={id} value={value ?? ""} onChange={(e) => onChange(Number(e.target.value))} className="sm:w-48">
          {years.map((year) => (
            <option key={year} value={year}>
              {format(option, { year })}
            </option>
          ))}
        </SelectInput>
      )}
    </Field>
  );
}

/** Commission-wide payouts for a Hijri year (aggregates only), by fund, region and programme. */
function AllocationCard({ t, years, onSessionEnded }: { t: Strings; years: number[]; onSessionEnded: () => void }) {
  const { intlLocale } = useI18n();
  const a = t.allocation;
  const [picked, setPicked] = useState<number | null>(null);
  const year = picked ?? years[0] ?? null;
  const { data, failure, loading } = useDonorResource<Allocation | null>(
    `me/allocation${year ? `?year=${year}` : ""}`,
    onSessionEnded,
  );
  const fmt = useMemo(() => formatters(intlLocale), [intlLocale]);
  const compact = useMemo(() => new Intl.NumberFormat(intlLocale, { notation: "compact", maximumFractionDigits: 1 }), [intlLocale]);
  const groups = data
    ? ([
        ["fund", a.byFund, data.byFund],
        ["region", a.byRegion, data.byRegion],
        ["track", a.byTrack, data.byTrack],
      ] as const).filter(([, , rows]) => rows.length > 0)
    : [];

  return (
    <Card id="allocation" title={a.title} intro={a.intro}>
      {years.length > 0 ? <YearSelect label={a.year} option={a.yearOption} years={years} value={year} onChange={setPicked} /> : null}
      <div className="mt-5" aria-live="polite">
        {loading ? <p className="text-sm text-muted-ink">{t.dashboard.loading}</p> : null}
        {failure && failure.status !== 401 ? <Notice tone="error">{failureText(t.errors, failure)}</Notice> : null}
        {data ? (
          <>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-brand/[0.05] p-4">
                <dt className="text-xs text-muted-ink">{a.total}</dt>
                <dd className="mt-1 text-2xl font-semibold text-navy">
                  {format(t.stats.amount, { amount: fmt.amount(data.totalDisbursedEtb) ?? "0" })}
                </dd>
              </div>
              <div className="rounded-xl bg-brand/[0.05] p-4">
                <dt className="text-xs text-muted-ink">{a.households}</dt>
                <dd className="mt-1 text-2xl font-semibold text-navy">{fmt.amount(data.households) ?? "0"}</dd>
              </div>
            </dl>
            {data.period?.label ? (
              <p className="mt-2 text-xs text-muted-ink">
                {format(a.period, {
                  label: data.period.label,
                  from: fmt.date(data.period.from) ?? "—",
                  to: fmt.date(data.period.to) ?? "—",
                })}
              </p>
            ) : null}
            {groups.length === 0 ? (
              <p className="mt-5 text-sm text-muted-ink">{a.empty}</p>
            ) : (
              <div className="mt-6 grid gap-6 lg:grid-cols-3" dir="ltr">
                {groups.map(([group, label, rows]) => (
                  <div key={group}>
                    <h3 className="mb-3 text-sm font-semibold text-navy">{label}</h3>
                    <BarList
                      items={rows.map((row) => ({
                        key: row.key,
                        label: allocationLabel(group, row.key, a),
                        detail: format(a.householdsCount, { count: fmt.amount(row.households) ?? "0" }),
                        value: row.disbursedEtb,
                      }))}
                      formatValue={(value) => compact.format(value)}
                      emptyText={a.empty}
                    />
                  </div>
                ))}
              </div>
            )}
            {data.note ? <p className="mt-4 text-xs text-muted-ink">{data.note}</p> : null}
          </>
        ) : null}
      </div>
    </Card>
  );
}

/** The giving statement PDF for a Hijri year, in the page's language. */
function StatementCard({
  t,
  years,
  locale,
  onSessionEnded,
}: {
  t: Strings;
  years: number[];
  locale: string;
  onSessionEnded: () => void;
}) {
  const st = t.statement;
  const [picked, setPicked] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const year = picked ?? years[0] ?? null;

  async function download() {
    setBusy(true);
    setError(null);
    const query = new URLSearchParams({ lang: locale });
    if (year) query.set("year", String(year));
    const result = await downloadDonorFile(`me/statement?${query}`, `ezac-statement-${year ?? "current"}.pdf`);
    setBusy(false);
    if (!result.ok) {
      if (result.status === 401) return onSessionEnded();
      setError(failureText(t.errors, result));
    }
  }

  return (
    <Card id="statement" title={st.title} intro={st.intro}>
      <div className="flex flex-wrap items-end gap-3">
        {years.length > 0 ? <YearSelect label={st.year} option={st.yearOption} years={years} value={year} onChange={setPicked} /> : null}
        <PrimaryButton type="button" onClick={download} disabled={busy}>
          <DownloadIcon className="h-4 w-4" aria-hidden="true" />
          {busy ? st.downloading : st.download}
        </PrimaryButton>
      </div>
      <div className="mt-4" aria-live="polite">
        {error ? <Notice tone="error">{error}</Notice> : null}
      </div>
    </Card>
  );
}
