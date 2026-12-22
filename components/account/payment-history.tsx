"use client";

import { type FormEvent, useMemo, useState } from "react";
import { DownloadIcon, FilterIcon } from "lucide-react";

import { downloadDonorFile, failureText, useDonorResource } from "@/components/account/donor-api";
import { type CauseOption, type HistoryPage, formatters } from "@/components/account/types";
import { Card, Field, Notice, PrimaryButton, SecondaryButton, SelectInput, TextInput } from "@/components/account/ui";
import { GENERAL_CAUSE_ID, type HistoryFilters, type HistoryType, HISTORY_TYPES, historyQuery } from "@/lib/account/query";
import { useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { format } from "@/lib/i18n/messages";
import { cn } from "@/lib/utils";

type Strings = Dictionary["account"];

const PAGE_SIZE = 20;
const EMPTY: HistoryFilters = { type: "", from: "", to: "", causeId: "" };

const STATUS_TONE: Record<string, string> = {
  succeeded: "bg-brand/10 text-brand",
  pending: "bg-amber-50 text-amber-800",
  failed: "bg-rose-50 text-rose-800",
};

/**
 * The donor's payments, newest first, with date range, cause and type
 * filters (GET /bff/donor/me/payments) and a certificate download per paid
 * payment. Filters apply on "Filter", not on every keystroke.
 */
export function PaymentHistory({ t, causes, onSessionEnded }: { t: Strings; causes: CauseOption[]; onSessionEnded: () => void }) {
  const { intlLocale } = useI18n();
  const h = t.history;
  const [draft, setDraft] = useState<HistoryFilters>(EMPTY);
  const [applied, setApplied] = useState<HistoryFilters>(EMPTY);
  const [page, setPage] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);

  const query = historyQuery({ ...applied, page, limit: PAGE_SIZE });
  const { data, failure, loading, reload } = useDonorResource<HistoryPage>(
    query.ok ? `me/payments?${query.query}` : null,
    onSessionEnded,
  );
  const fmt = useMemo(() => formatters(intlLocale), [intlLocale]);
  const filtered = !!(applied.type || applied.from || applied.to || applied.causeId);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const check = historyQuery({ ...draft, page: 1, limit: PAGE_SIZE });
    if (!check.ok) {
      setProblem(check.problem === "range" ? t.errors.range : check.problem === "dates" ? t.errors.dates : t.errors.invalidRequest);
      return;
    }
    setProblem(null);
    setPage(1);
    setApplied(draft);
  }

  function clear() {
    setDraft(EMPTY);
    setApplied(EMPTY);
    setPage(1);
    setProblem(null);
  }

  async function download(certificateId: string) {
    setDownloadError(null);
    setDownloading(certificateId);
    const result = await downloadDonorFile(`certificates/${encodeURIComponent(certificateId)}/pdf`, `${certificateId}.pdf`);
    setDownloading(null);
    if (!result.ok) {
      if (result.status === 401) onSessionEnded();
      else setDownloadError(failureText(t.errors, result));
    }
  }

  const items = data?.items ?? [];
  const pages = Math.max(1, data?.pagination?.totalPages ?? 1);

  return (
    <Card id="history" title={h.title} intro={h.intro}>
      <form method="post" onSubmit={apply} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_1fr_auto]" noValidate>
        <Field label={h.from}>
          {(id) => (
            <TextInput id={id} type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
          )}
        </Field>
        <Field label={h.to}>
          {(id) => <TextInput id={id} type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />}
        </Field>
        <Field label={h.cause}>
          {(id) => (
            <SelectInput id={id} value={draft.causeId} onChange={(e) => setDraft({ ...draft, causeId: e.target.value })}>
              <option value="">{h.allCauses}</option>
              <option value={GENERAL_CAUSE_ID}>{h.generalFund}</option>
              {causes.filter((cause) => cause.id !== GENERAL_CAUSE_ID).map((cause) => (
                <option key={cause.id} value={cause.id} lang={cause.lang} dir={cause.dir}>
                  {cause.title}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
        <Field label={h.type}>
          {(id) => (
            <SelectInput
              id={id}
              value={draft.type}
              onChange={(e) => setDraft({ ...draft, type: e.target.value as HistoryType | "" })}
            >
              <option value="">{h.allTypes}</option>
              {HISTORY_TYPES.map((type) => (
                <option key={type} value={type}>
                  {h.types[type]}
                </option>
              ))}
            </SelectInput>
          )}
        </Field>
        <div className="flex items-end gap-2">
          <PrimaryButton type="submit">
            <FilterIcon className="h-4 w-4" aria-hidden="true" />
            {h.apply}
          </PrimaryButton>
          {filtered ? (
            <SecondaryButton type="button" onClick={clear}>
              {h.clear}
            </SecondaryButton>
          ) : null}
        </div>
      </form>

      <div className="mt-4 space-y-3" aria-live="polite">
        {problem ? <Notice tone="error">{problem}</Notice> : null}
        {applied.causeId ? <p className="text-xs text-muted-ink">{h.cardNote}</p> : null}
        {downloadError ? <Notice tone="error">{downloadError}</Notice> : null}
        {failure && failure.status !== 401 ? (
          <Notice tone="error">
            {failureText(t.errors, failure)}{" "}
            <button type="button" onClick={reload} className="font-medium underline">
              {t.dashboard.retry}
            </button>
          </Notice>
        ) : null}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[44rem] text-start text-sm">
          <caption className="sr-only">{h.caption}</caption>
          <thead>
            <tr className="border-b border-black/10 text-xs text-muted-ink">
              {[h.columns.date, h.columns.amount, h.columns.cause, h.columns.status, h.columns.reference, h.columns.certificate].map(
                (label) => (
                  <th key={label} scope="col" className="px-2 py-2 text-start font-medium">
                    {label}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} className="px-2 py-6 text-center text-muted-ink">
                  {t.dashboard.loading}
                </td>
              </tr>
            ) : items.length === 0 && !failure ? (
              <tr>
                <td colSpan={6} className="px-2 py-6 text-center text-muted-ink">
                  {filtered ? h.emptyFiltered : h.empty}
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const amount = fmt.amount(item.amountEtb);
                const status = item.status?.toLowerCase() ?? "";
                const statusLabel = (h.statuses as Record<string, string>)[status] ?? item.status;
                return (
                  <tr key={`${item.type}-${item.paymentId}`} className="border-b border-black/5 align-top">
                    <td className="px-2 py-3 whitespace-nowrap text-navy">{fmt.date(item.paidAt ?? item.createdAt) ?? h.none}</td>
                    <td className="px-2 py-3 whitespace-nowrap font-medium text-navy tabular-nums">
                      {amount ? format(t.stats.amount, { amount }) : h.none}
                      <span className="block text-xs font-normal text-muted-ink">{h.types[item.type] ?? item.type}</span>
                    </td>
                    <td className="px-2 py-3 text-navy">{item.causeTitle || (item.type === "card" ? h.none : h.generalFund)}</td>
                    <td className="px-2 py-3">
                      <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs", STATUS_TONE[status] ?? "bg-black/[0.05] text-black/70")}>
                        {statusLabel}
                      </span>
                    </td>
                    <td className="px-2 py-3 font-mono text-xs text-navy" dir="ltr">
                      {item.reference || h.none}
                    </td>
                    <td className="px-2 py-3">
                      {item.certificateId && item.type !== "card" ? (
                        <button
                          type="button"
                          onClick={() => download(item.certificateId as string)}
                          disabled={downloading === item.certificateId}
                          title={format(h.downloadTitle, { id: item.certificateId })}
                          className="inline-flex items-center gap-1.5 text-sm text-brand hover:underline disabled:opacity-60"
                        >
                          <DownloadIcon className="h-4 w-4" aria-hidden="true" />
                          <bdi className="font-mono text-xs">{item.certificateId}</bdi>
                        </button>
                      ) : (
                        <span className="text-muted-ink">{h.none}</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 ? (
        <nav className="mt-4 flex items-center justify-between gap-3 text-sm" aria-label={h.title}>
          <SecondaryButton type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1 || loading}>
            {h.previous}
          </SecondaryButton>
          <span className="text-muted-ink">{format(h.pageOf, { page, pages })}</span>
          <SecondaryButton type="button" onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page >= pages || loading}>
            {h.next}
          </SecondaryButton>
        </nav>
      ) : null}
    </Card>
  );
}
