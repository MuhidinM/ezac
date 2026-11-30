/** Shapes of the donor BFF answers (payment-service and auth-service, RR §18.7, §25.7). */

export type GivingTotals = {
  totalZakatPaidEtb: number;
  totalSadaqahEtb: number;
  paymentsCount: number;
};

export type GivingSummary = GivingTotals & {
  period: { label: string; from: string; to: string };
  causesSupported?: number;
  allTime: GivingTotals;
};

export type HistoryItem = {
  paymentId: string;
  type: "zakat" | "sadaqah" | "card";
  zakatType?: string;
  amountEtb?: number;
  amountUsd?: number;
  methodLabel?: string;
  cardPurpose?: string;
  status: string;
  reference?: string;
  paidAt?: string;
  certificateId?: string;
  createdAt?: string;
  causeTitle?: string;
};

export type HistoryPage = {
  items: HistoryItem[];
  pagination: { page: number; limit: number; totalItems: number; totalPages: number };
};

export type Consent = {
  privacyNoticeVersion: string | null;
  accepted: boolean | null;
  recordedAt: string | null;
  currentNoticeVersion: string | null;
};

/** A cause in the history filter; `lang` and `dir` when its title fell back to English (foreignText). */
export type CauseOption = { id: string; title: string; lang?: string; dir?: "ltr" | "rtl" };

/** Amount and date formatters for the page's language (Addis Ababa days). */
export function formatters(intlLocale: string) {
  const number = new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 2 });
  return {
    amount: (value: number | null | undefined) => (typeof value === "number" ? number.format(value) : null),
    date: (value: string | null | undefined) => {
      const date = value ? new Date(value) : null;
      return date && !Number.isNaN(date.getTime())
        ? date.toLocaleDateString(intlLocale, { dateStyle: "medium", timeZone: "Africa/Addis_Ababa" })
        : null;
    },
  };
}
