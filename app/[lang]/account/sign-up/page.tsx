import type { Metadata } from "next";

import { SignUpForm } from "@/components/account/sign-up-form";
import { Section } from "@/components/site/sections";
import { SitePage } from "@/components/site/site-page";
import { getDictionary, localeFromParam } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/seo";

const PATH = "/account/sign-up";

export async function generateMetadata({ params }: PageProps<"/[lang]/account/sign-up">): Promise<Metadata> {
  const locale = localeFromParam((await params).lang);
  const { account } = await getDictionary(locale);
  return pageMetadata({ locale, path: PATH, ...account.signUp.meta, noIndex: true });
}

/** Donor sign-up with an SMS code (phone first; the backend takes no email for donors). */
export default async function DonorSignUpPage({ params }: PageProps<"/[lang]/account/sign-up">) {
  const locale = localeFromParam((await params).lang);
  const { account } = await getDictionary(locale);
  return (
    <SitePage eyebrow={account.eyebrow} title={account.signUp.title} intro={account.signUp.intro}>
      <Section>
        <SignUpForm t={account} />
      </Section>
    </SitePage>
  );
}
