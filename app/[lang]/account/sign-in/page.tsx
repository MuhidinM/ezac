import type { Metadata } from "next";
import { Suspense } from "react";

import { SignInForm } from "@/components/account/sign-in-form";
import { Section } from "@/components/site/sections";
import { SitePage } from "@/components/site/site-page";
import { getDictionary, localeFromParam } from "@/lib/i18n/server";
import { pageMetadata } from "@/lib/seo";

const PATH = "/account/sign-in";

export async function generateMetadata({ params }: PageProps<"/[lang]/account/sign-in">): Promise<Metadata> {
  const locale = localeFromParam((await params).lang);
  const { account } = await getDictionary(locale);
  return pageMetadata({ locale, path: PATH, ...account.signIn.meta, noIndex: true });
}

/** Donor sign-in. Staff sign in at /login; this page refuses staff accounts. */
export default async function DonorSignInPage({ params }: PageProps<"/[lang]/account/sign-in">) {
  const locale = localeFromParam((await params).lang);
  const { account } = await getDictionary(locale);
  return (
    <SitePage eyebrow={account.eyebrow} title={account.signIn.title} intro={account.signIn.intro}>
      <Section>
        {/* The form reads ?notice= from the URL, so it renders in the browser. */}
        <Suspense fallback={null}>
          <SignInForm t={account} />
        </Suspense>
      </Section>
    </SitePage>
  );
}
