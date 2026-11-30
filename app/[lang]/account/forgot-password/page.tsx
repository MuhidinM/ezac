import type { Metadata } from "next";

import { PasswordResetForm } from "@/components/account/password-reset-form";
import { Section } from "@/components/site/sections";
import { SitePage } from "@/components/site/site-page";
import { getDictionary, localeFromParam } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/seo";

const PATH = "/account/forgot-password";

export async function generateMetadata({ params }: PageProps<"/[lang]/account/forgot-password">): Promise<Metadata> {
  const locale = localeFromParam((await params).lang);
  const { account } = await getDictionary(locale);
  return pageMetadata({ locale, path: PATH, ...account.reset.meta, noIndex: true });
}

/** Forgotten password for donor accounts (an SMS code; staff can't use this flow). */
export default async function DonorPasswordResetPage({ params }: PageProps<"/[lang]/account/forgot-password">) {
  const locale = localeFromParam((await params).lang);
  const { account } = await getDictionary(locale);
  return (
    <SitePage eyebrow={account.eyebrow} title={account.reset.title} intro={account.reset.intro}>
      <Section>
        <PasswordResetForm t={account} />
      </Section>
    </SitePage>
  );
}
