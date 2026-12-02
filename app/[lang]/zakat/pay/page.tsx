import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2Icon,
  HistoryIcon,
  QrCodeIcon,
  ReceiptIcon,
  ShieldCheckIcon,
} from "lucide-react";

import { JsonLd } from "@/components/seo/json-ld";
import { CtaBand, FeatureGrid, Section, SectionHeading, StepList } from "@/components/site/sections";
import { SitePage } from "@/components/site/site-page";
import { PayByQr } from "@/components/zakat/pay-by-qr";
import { CITIZEN_APP_DOWNLOAD_URL } from "@/lib/constants/app-download";
import { localizedPath } from "@/lib/i18n/config";
import { getDictionary, localeFromParam } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/seo";
import { breadcrumbJsonLd } from "@/lib/structured-data";
import { type GivingKind, isCauseId, parsePayAmount } from "@/lib/zakat/guest-payment";
import { getCause } from "@/lib/zakat/impact";

const PATH = "/zakat/pay";

/** Paired by position with giving.pay.channels.items. */
const CHANNEL_ICONS = [QrCodeIcon, Building2Icon, ShieldCheckIcon, ReceiptIcon];

export async function generateMetadata({ params }: PageProps<"/[lang]/zakat/pay">): Promise<Metadata> {
  const locale = localeFromParam((await params).lang);
  const { giving } = await getDictionary(locale);
  return pageMetadata({ locale, path: PATH, ...giving.pay.meta });
}

export default async function PayZakatPage({ params, searchParams }: PageProps<"/[lang]/zakat/pay">) {
  const locale = localeFromParam((await params).lang);
  const query = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  // ?amount= comes from the calculator: shown as the Zakat due, not edited
  // (checked again here and by the BFF; anything odd gives the open form).
  const lockedAmount = parsePayAmount(first(query.amount));
  // ?cause= comes from a cause's Give button: an open cause, or the general fund.
  const causeParam = first(query.cause);
  const found = lockedAmount === null && isCauseId(causeParam) ? await getCause(causeParam, locale).catch(() => null) : null;
  const cause = found && found.status !== "closed" ? found : null;
  const kinds: GivingKind[] =
    lockedAmount !== null ? ["zakat"] : cause && !cause.acceptsZakat ? ["sadaqah"] : ["zakat", "sadaqah"];
  const { giving, account } = await getDictionary(locale);
  const t = giving.pay;
  const primary = { label: t.cta.primary, href: localizedPath(locale, "/zakat/calculator"), title: t.cta.primaryTitle };
  const secondary = {
    label: t.cta.secondary,
    href: localizedPath(locale, "/transparency/dashboard"),
    title: t.cta.secondaryTitle,
  };

  return (
    <>
      <SitePage eyebrow={t.hero.eyebrow} title={t.hero.title} accent={t.hero.accent} intro={t.hero.intro}>
        {/* The calculator's "Proceed to Pay Zakat" lands here with ?amount=: a QR for that amount. */}
        <Section>
          <SectionHeading eyebrow={t.qr.eyebrow} title={t.qr.title} intro={t.qr.intro} />
          <div className="mt-10">
            <PayByQr
              t={t.qr}
              lockedAmount={lockedAmount}
              kinds={kinds}
              cause={cause ? { id: cause.id, title: cause.title } : null}
              recalculateHref={localizedPath(locale, "/zakat/calculator")}
              verifyHref={`${localizedPath(locale, "/how-it-works")}#check-certificate`}
              appUrl={CITIZEN_APP_DOWNLOAD_URL}
            />
          </div>
        </Section>
        <Section muted>
          <SectionHeading eyebrow={t.channels.eyebrow} title={t.channels.title} intro={t.channels.intro} />
          <FeatureGrid
            items={t.channels.items.map((item, index) => ({ ...item, icon: CHANNEL_ICONS[index] }))}
            columns={2}
          />
        </Section>
        <Section>
          <SectionHeading eyebrow={t.steps.eyebrow} title={t.steps.title} intro={t.steps.intro} />
          <StepList steps={t.steps.items} />
        </Section>
        <Section muted>
          {/* Optional: a donor account keeps the history. Paying as a guest in the app is unchanged. */}
          <div className="mx-auto flex max-w-3xl flex-col items-center gap-3 rounded-3xl bg-brand/[0.05] p-6 text-center sm:flex-row sm:text-start">
            <HistoryIcon className="h-6 w-6 shrink-0 text-brand" aria-hidden="true" />
            <div className="flex-1">
              <h2 className="text-base font-semibold text-navy">{account.payLink.title}</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted-ink">{account.payLink.body}</p>
            </div>
            <div className="flex shrink-0 flex-wrap justify-center gap-2">
              <Link
                href={localizedPath(locale, "/account/sign-in")}
                title={account.payLink.signInTitle}
                className="inline-flex items-center rounded-full bg-brand px-5 py-2.5 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              >
                {account.payLink.signIn}
              </Link>
              <Link
                href={localizedPath(locale, "/account/sign-up")}
                className="inline-flex items-center rounded-full border border-brand/30 bg-white px-5 py-2.5 text-sm font-medium text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
              >
                {account.payLink.signUp}
              </Link>
            </div>
          </div>
        </Section>
        <CtaBand title={t.cta.title} body={t.cta.body} primary={primary} secondary={secondary} />
      </SitePage>
      <JsonLd
        data={breadcrumbJsonLd(locale, [
          { name: giving.breadcrumbs.home, path: "/" },
          { name: t.breadcrumb, path: PATH },
        ])}
      />
    </>
  );
}
