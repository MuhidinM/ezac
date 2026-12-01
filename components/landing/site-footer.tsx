"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { format } from "@/lib/i18n/messages";

import { DX_VALLEY_URL } from "./partner-links";

type FooterLinkKey = keyof Dictionary["common"]["footer"]["links"];

// There is no Terms page yet; add it here once the Commission publishes one.
const FOOTER_LINKS: { key: FooterLinkKey; href: string }[] = [
  { key: "privacy", href: "/privacy" },
  { key: "faq", href: "/faq" },
  { key: "fatwas", href: "/fatwas" },
  { key: "contact", href: "/contact" },
];

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";

// Social links are left out until the Commission confirms its official
// accounts; add them here (with the right brand icons) once it does.

/**
 * A client component so it can read the shared strings from the language
 * context: it renders under server pages and under the error boundary alike.
 */
export function SiteFooter() {
  const { common, href, year } = useI18n();
  const footer = common.footer;

  return (
    <footer className="relative z-10 w-full bg-white">
      <div className="mx-auto max-w-7xl px-4 pt-0 pb-16 sm:px-8">
        <div className="rounded-3xl border border-black/5 bg-white p-2 shadow-xl shadow-black/5">
          <div className="rounded-2xl border border-black/5 px-6 py-8 sm:px-8 sm:py-10">
            <div className="flex flex-col gap-10">
              <Link
                href={href("/")}
                title={common.nav.home.title}
                className={`flex w-fit items-center gap-3 rounded-sm ${FOCUS_RING}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- brand mark served as a static asset */}
                <img src="/logo.svg" alt={common.site.logoAlt} width={36} height={36} className="h-9 w-auto" />
                <span className="flex flex-col leading-tight">
                  <span className="font-serif-display text-lg tracking-tight text-navy">{common.site.name}</span>
                  <span className="text-xs uppercase tracking-[0.12em] text-muted-ink">{common.nav.home.tagline}</span>
                </span>
              </Link>

              <nav
                aria-label={footer.ariaLabel}
                className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-x-8 md:flex md:flex-wrap md:gap-x-6"
              >
                {FOOTER_LINKS.map((link) => (
                  <Link
                    key={link.key}
                    href={href(link.href)}
                    title={footer.links[link.key].title}
                    className={`w-fit rounded-sm text-sm text-muted-ink transition-colors hover:text-navy ${FOCUS_RING}`}
                  >
                    {footer.links[link.key].label}
                  </Link>
                ))}
              </nav>

              <div className="flex flex-col gap-2 border-t border-black/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-ink">{format(footer.copyright, { year })}</p>
                <a
                  href={DX_VALLEY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={footer.developedByTitle}
                  className={`w-fit rounded-sm text-xs text-accent-ink transition-colors hover:text-brand ${FOCUS_RING}`}
                >
                  {footer.developedBy}
                  <span className="sr-only"> {common.newTab}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
