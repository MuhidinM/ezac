"use client";

import Link from "next/link";

import { useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";
import { format } from "@/lib/i18n/messages";

import { FooterWordmark } from "./footer-wordmark";
import { DX_VALLEY_URL } from "./partner-links";

type Nav = Dictionary["common"]["nav"];
type NavLinkKey = keyof Nav["links"];
type FooterLinkKey = keyof Dictionary["common"]["footer"]["links"];

type FooterLink =
  | { from: "nav"; key: NavLinkKey; href: string }
  | { from: "footer"; key: FooterLinkKey; href: string };

/**
 * Three columns named after the navbar groups, so every label and tooltip is
 * one the site already translates. There is no Terms page yet; add it under
 * "about" once the Commission publishes one.
 */
const COLUMNS: { group: keyof Nav["groups"]; links: FooterLink[] }[] = [
  {
    group: "zakat",
    links: [
      { from: "nav", key: "calculator", href: "/zakat/calculator" },
      { from: "nav", key: "pay", href: "/zakat/pay" },
      { from: "nav", key: "causes", href: "/causes" },
      { from: "footer", key: "fatwas", href: "/fatwas" },
    ],
  },
  {
    group: "transparency",
    links: [
      { from: "nav", key: "dashboard", href: "/transparency/dashboard" },
      { from: "nav", key: "howItWorks", href: "/how-it-works" },
      { from: "nav", key: "reports", href: "/transparency/reports" },
    ],
  },
  {
    group: "about",
    links: [
      { from: "nav", key: "about", href: "/about" },
      { from: "footer", key: "faq", href: "/faq" },
      { from: "footer", key: "contact", href: "/contact" },
      { from: "footer", key: "privacy", href: "/privacy" },
    ],
  },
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
  const nav = common.nav;

  return (
    <footer className="relative z-10 w-full bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-8">
        <div className="relative overflow-hidden">
          <div className="px-2 pt-16 sm:px-6 sm:pt-20">
            <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-16">
              <div className="max-w-sm">
                <Link
                  href={href("/")}
                  title={nav.home.title}
                  className={`flex w-fit items-center gap-3 rounded-sm ${FOCUS_RING}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- brand mark served as a static asset */}
                  <img src="/logo.svg" alt={common.site.logoAlt} width={40} height={40} className="h-10 w-auto" />
                  <span className="flex flex-col leading-tight">
                    <span className="font-serif-display text-2xl tracking-tight text-navy">{common.site.name}</span>
                    <span className="text-[11px] uppercase tracking-[0.14em] text-muted-ink">{nav.home.tagline}</span>
                  </span>
                </Link>
                <p className="mt-6 text-sm leading-relaxed text-muted-ink">{common.site.tagline}</p>
              </div>

              <nav aria-label={footer.ariaLabel} className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3 lg:gap-x-14">
                {COLUMNS.map((column) => (
                  <div key={column.group}>
                    <h2 className="text-xs uppercase tracking-[0.16em] text-brand">{nav.groups[column.group]}</h2>
                    <ul className="mt-5 space-y-3">
                      {column.links.map((link) => {
                        const strings = link.from === "nav" ? nav.links[link.key] : footer.links[link.key];
                        return (
                          <li key={link.key}>
                            <Link
                              href={href(link.href)}
                              title={strings.title}
                              className={`group/link inline-flex items-center rounded-sm text-sm text-navy/70 transition-colors hover:text-navy ${FOCUS_RING}`}
                            >
                              {/* A short accent dash slides in on hover. */}
                              <span
                                aria-hidden="true"
                                className="h-px w-0 bg-accent-fill transition-all duration-300 group-hover/link:me-2 group-hover/link:w-3 motion-reduce:transition-none"
                              />
                              {strings.label}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </nav>
            </div>

            <div className="mt-12 flex flex-col gap-2 border-t border-navy/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-ink">{format(footer.copyright, { year })}</p>
              <a
                href={DX_VALLEY_URL}
                target="_blank"
                rel="noopener noreferrer"
                title={footer.developedByTitle}
                className={`w-fit rounded-sm text-xs text-accent-ink underline decoration-accent-ink/30 underline-offset-4 transition-colors hover:text-brand hover:decoration-brand/40 ${FOCUS_RING}`}
              >
                {footer.developedBy}
                <span className="sr-only"> {common.newTab}</span>
              </a>
            </div>
          </div>

          {/* The wordmark sits on the page's bottom edge, which crops its feet. */}
          <div className="-mb-[3%] px-2 pt-6 sm:px-10 lg:px-20">
            <FooterWordmark />
          </div>
        </div>
      </div>
    </footer>
  );
}
