import type { Metadata } from "next";

import { DonorDashboard } from "@/components/account/donor-dashboard";
import type { CauseOption } from "@/components/account/types";
import { Section } from "@/components/site/sections";
import { SitePage } from "@/components/site/site-page";
import type { Locale } from "@/lib/i18n/config";
import { getDictionary, localeFromParam } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/seo";
import { foreignText } from "@/lib/zakat/content";
import { getCauses } from "@/lib/zakat/impact";

const PATH = "/account";

// The cause list for the history filter refreshes like the causes page.
export const revalidate = 300;

export async function generateMetadata({ params }: PageProps<"/[lang]/account">): Promise<Metadata> {
  const locale = localeFromParam((await params).lang);
  const { account } = await getDictionary(locale);
  return pageMetadata({ locale, path: PATH, ...account.dashboard.meta, noIndex: true });
}

/** Active and closed causes, for the "Cause" filter on the payment history. */
async function causeOptions(locale: Locale): Promise<CauseOption[]> {
  const [active, closed] = await Promise.all([
    getCauses({ status: "active", limit: 100, locale }),
    getCauses({ status: "closed", limit: 100, locale }),
  ]);
  const seen = new Set<string>();
  return [...(active?.items ?? []), ...(closed?.items ?? [])]
    .filter((cause) => !seen.has(cause.id) && seen.add(cause.id))
    .map((cause) => ({ id: cause.id, title: cause.title, ...foreignText(cause.lang, locale) }));
}

/**
 * The donor's account page. The HTML is the same for everyone (no personal
 * data); the browser loads the donor's figures from /bff/donor/* and sends a
 * visitor without a donor session to sign in.
 */
export default async function AccountPage({ params }: PageProps<"/[lang]/account">) {
  const locale = localeFromParam((await params).lang);
  const { account } = await getDictionary(locale);
  const causes = await causeOptions(locale).catch(() => []);

  return (
    <SitePage eyebrow={account.eyebrow} title={account.dashboard.title}>
      <Section>
        <DonorDashboard t={account} causes={causes} />
      </Section>
    </SitePage>
  );
}
