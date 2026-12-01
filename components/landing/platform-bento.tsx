import type { CSSProperties, ReactNode } from "react";
import {
  ArrowUpRightIcon,
  BadgeCheckIcon,
  BanknoteIcon,
  BookOpenIcon,
  Building2Icon,
  CalculatorIcon,
  CoinsIcon,
  DropletsIcon,
  GemIcon,
  HomeIcon,
  LandmarkIcon,
  PawPrintIcon,
  QrCodeIcon,
  SproutIcon,
  StoreIcon,
  TreesIcon,
  WheatIcon,
} from "lucide-react";

import { LocalizedLink } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";

type Strings = Dictionary["home"]["platform"];
type NavLinks = Dictionary["common"]["nav"]["links"];

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";

/** A light tile: an illustration on top, title and body below, the whole tile a link. */
function Tile({
  href,
  title,
  linkTitle,
  body,
  visual,
  className = "",
}: {
  href: string;
  title: string;
  linkTitle: string;
  body: string;
  visual: ReactNode;
  className?: string;
}) {
  return (
    <LocalizedLink
      href={href}
      title={linkTitle}
      className={`group card card-hover relative flex flex-col overflow-hidden ${FOCUS_RING} ${className}`}
    >
      <ArrowUpRightIcon
        aria-hidden="true"
        className="absolute end-5 top-5 z-10 h-4 w-4 text-navy/30 transition-all duration-300 group-hover:text-brand rtl:-scale-x-100 ltr:group-hover:translate-x-0.5 ltr:group-hover:-translate-y-0.5 rtl:group-hover:-translate-x-0.5 rtl:group-hover:-translate-y-0.5"
      />
      <div aria-hidden="true" className="relative h-40 shrink-0 overflow-hidden">
        {visual}
      </div>
      <div className="mt-auto px-6 pb-6">
        <h3 className="font-serif-display text-2xl leading-tight tracking-[-0.5px] text-navy">{title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-ink">{body}</p>
      </div>
    </LocalizedLink>
  );
}

/* ---------- Illustrations (decoration only) ---------- */

/** Asset icons circle the calculator, the way the calculator gathers what you own. */
const ORBIT = [BanknoteIcon, GemIcon, CoinsIcon, StoreIcon, WheatIcon, PawPrintIcon];

function CalculatorOrbit() {
  return (
    <div className="relative mx-auto aspect-square w-[260px] sm:w-[300px]">
      <div className="absolute inset-0 rounded-full border border-white/15" />
      <div className="absolute inset-[18%] rounded-full border border-dashed border-white/20" />
      <div className="absolute inset-0 animate-[spin_40s_linear_infinite] motion-reduce:animate-none">
        {ORBIT.map((Icon, i) => {
          const angle = (360 / ORBIT.length) * i;
          return (
            <span
              key={i}
              className="absolute top-1/2 left-1/2 -mt-5 -ml-5"
              style={{ transform: `rotate(${angle}deg) translateY(-130px) rotate(-${angle}deg)` }}
            >
              <span className="flex h-10 w-10 animate-[spin_40s_linear_infinite_reverse] items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/20 backdrop-blur-sm motion-reduce:animate-none sm:h-11 sm:w-11">
                <Icon className="h-[18px] w-[18px] text-white" />
              </span>
            </span>
          );
        })}
      </div>
      <div className="absolute inset-0 m-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-white shadow-[0_20px_40px_-12px_rgba(0,0,0,0.35)]">
        <CalculatorIcon className="h-10 w-10 text-brand" strokeWidth={1.5} />
        <span className="absolute -end-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-accent-fill text-[10px] font-semibold text-navy">
          %
        </span>
      </div>
    </div>
  );
}

/** Three bank apps send money along flowing lines into one QR code. */
function QrFlow() {
  const paths = ["M40 132 C 40 90, 130 96, 130 62", "M130 132 L 130 62", "M220 132 C 220 90, 130 96, 130 62"];
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <svg viewBox="0 0 260 160" className="h-full w-full">
        {paths.map((d) => (
          <g key={d}>
            <path d={d} fill="none" stroke="rgb(0 21 57 / 0.08)" strokeWidth="2" />
            <path
              d={d}
              fill="none"
              stroke="#007050"
              strokeWidth="2"
              strokeDasharray="4 8"
              strokeLinecap="round"
              className="animate-[dash-march_1.2s_linear_infinite] [animation-direction:reverse] motion-reduce:animate-none"
            />
          </g>
        ))}
      </svg>
      <span className="absolute top-5 left-1/2 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-2xl bg-white shadow-[0_10px_24px_-10px_rgba(0,21,57,0.3)] ring-1 ring-navy/5">
        <QrCodeIcon className="h-7 w-7 text-navy" strokeWidth={1.5} />
      </span>
      {[15, 50, 85].map((left) => (
        <span
          key={left}
          className="absolute bottom-3 flex h-10 w-10 -translate-x-1/2 items-center justify-center rounded-full bg-white ring-1 ring-navy/8"
          style={{ left: `${left}%` }}
        >
          <LandmarkIcon className="h-[18px] w-[18px] text-navy/60" />
        </span>
      ))}
    </div>
  );
}

/** A certificate card that straightens on hover. */
function CertificateCard() {
  return (
    <div className="absolute inset-x-8 top-6 rotate-[-4deg] rounded-xl bg-white p-4 shadow-[0_18px_36px_-16px_rgba(0,21,57,0.35)] ring-1 ring-navy/5 transition-transform duration-500 group-hover:-translate-y-1 group-hover:rotate-0 motion-reduce:transition-none">
      <div className="flex items-center justify-between">
        <span className="h-2 w-16 rounded-full bg-navy/15" />
        <span className="font-mono text-[10px] tracking-wider text-navy/40">№ 000248</span>
      </div>
      <div className="mt-3 space-y-1.5">
        <span className="block h-1.5 w-full rounded-full bg-navy/8" />
        <span className="block h-1.5 w-4/5 rounded-full bg-navy/8" />
        <span className="block h-1.5 w-3/5 rounded-full bg-navy/8" />
      </div>
      <div className="mt-4 flex items-end justify-between">
        <span className="h-px w-20 bg-navy/20" />
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand/10">
          <BadgeCheckIcon className="h-5 w-5 text-brand" />
        </span>
      </div>
    </div>
  );
}

/** Bars that rise and fall like a live chart, with a pulsing "live" dot. */
const BARS = [0.55, 0.8, 0.45, 0.9, 0.65, 1, 0.7, 0.85, 0.5, 0.95, 0.6, 0.8, 0.72, 0.9];

function LiveBars({ label }: { label: string }) {
  return (
    <div className="absolute inset-x-6 top-6 bottom-0 flex flex-col">
      <span className="flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-brand">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand/60 motion-reduce:animate-none" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
        </span>
        {label}
      </span>
      <div className="mt-4 flex flex-1 items-end gap-1.5 sm:gap-2">
        {BARS.map((height, i) => (
          <span
            key={i}
            className={`flex-1 origin-bottom animate-[bar-rise_3.2s_ease-in-out_infinite] rounded-t-md motion-reduce:animate-none ${
              i % 4 === 3 ? "bg-accent-fill/70" : "bg-brand/70"
            }`}
            style={
              {
                height: `${height * 100}%`,
                animationDelay: `${-i * 0.37}s`,
                "--bar-low": String(0.45 + (i % 3) * 0.1),
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}

/** What a Waqf can hold or give: a slow belt of icons. */
const WAQF_ICONS = [HomeIcon, Building2Icon, TreesIcon, BookOpenIcon, DropletsIcon, SproutIcon, LandmarkIcon];

function WaqfBelt() {
  return (
    <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_15%,black_85%,transparent)]">
      <div className="flex w-max animate-[marquee_26s_linear_infinite] gap-4 rtl:animate-[marquee-rtl_26s_linear_infinite] motion-reduce:animate-none">
        {[...WAQF_ICONS, ...WAQF_ICONS].map((Icon, i) => (
          <span
            key={i}
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white shadow-[0_10px_22px_-12px_rgba(0,21,57,0.3)] ring-1 ring-navy/5 ${
              i % 2 ? "-rotate-3" : "rotate-3"
            }`}
          >
            <Icon className={`h-7 w-7 ${i % 3 === 0 ? "text-accent-ink" : "text-brand"}`} strokeWidth={1.5} />
          </span>
        ))}
      </div>
    </div>
  );
}

/** A grid of cells around a building; cells light up on hover. */
function BusinessGrid() {
  const lit = [2, 7, 9, 12, 15, 17, 22];
  return (
    <div className="absolute inset-0 flex items-center justify-center [mask-image:radial-gradient(ellipse_at_center,black_35%,transparent_75%)]">
      <div className="grid grid-cols-8 gap-1.5">
        {Array.from({ length: 24 }, (_, i) => {
          const center = i === 11 || i === 12;
          return (
            <span
              key={i}
              className={`flex h-10 w-10 items-center justify-center rounded-lg ring-1 ring-navy/6 transition-colors duration-500 ${
                center ? "bg-white" : lit.includes(i) ? "bg-white/40 group-hover:bg-brand/15" : "bg-white/40"
              }`}
              style={{ transitionDelay: `${(i % 8) * 40}ms` }}
            >
              {i === 11 ? <Building2Icon className="h-5 w-5 text-navy" strokeWidth={1.5} /> : null}
              {i === 12 ? <CoinsIcon className="h-5 w-5 text-accent-ink" strokeWidth={1.5} /> : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- Section ---------- */

/**
 * "Everything for your Zakat, in one place": a bento of what the platform
 * does. A bold green tile for the calculator, light illustrated tiles for
 * the rest, each linking to its page.
 */
export function PlatformBento({ t, links, liveLabel }: { t: Strings; links: NavLinks; liveLabel: string }) {
  return (
    <section aria-labelledby="platform-title" className="relative z-10 w-full bg-white">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs uppercase tracking-[0.16em] text-muted-ink">{t.eyebrow}</p>
          <h2
            id="platform-title"
            className="font-serif-display mt-3 text-4xl leading-none tracking-[-1.8px] text-navy sm:text-5xl md:text-6xl"
          >
            {t.title.before}
            <span className="italic text-accent-ink">{t.title.accent}</span>
            {t.title.after}
          </h2>
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-ink sm:text-lg">{t.intro}</p>
        </div>

        <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {/* Hero tile: the calculator, on brand green. */}
          <div
            data-surface="brand"
            className="relative isolate flex flex-col overflow-hidden rounded-[1.5rem] bg-brand text-white md:col-span-2 lg:row-span-2"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -end-24 -top-16 -z-10 aspect-[1200/1038] h-[70%] bg-[url(/images/bg.webp)] bg-contain bg-no-repeat opacity-40 select-none"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-32 -start-32 -z-10 h-80 w-80 rounded-full bg-accent-fill/25 blur-3xl"
            />
            <div aria-hidden="true" className="flex flex-1 items-center justify-center overflow-hidden pt-10 pb-4">
              <CalculatorOrbit />
            </div>
            <div className="px-7 pb-7 sm:px-9 sm:pb-9">
              <h3 className="font-serif-display text-3xl leading-tight tracking-[-0.8px] sm:text-4xl">{t.hero.title}</h3>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-white/80 sm:text-base">{t.hero.body}</p>
              <LocalizedLink
                href="/zakat/calculator"
                title={t.hero.ctaTitle}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-medium text-brand transition-transform duration-300 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand"
              >
                <CalculatorIcon aria-hidden="true" className="h-4 w-4" />
                {t.hero.cta}
              </LocalizedLink>
            </div>
          </div>

          <Tile
            href="/zakat/pay"
            title={t.qr.title}
            linkTitle={links.pay.title}
            body={t.qr.body}
            visual={<QrFlow />}
          />
          <Tile
            href="/how-it-works#check-certificate"
            title={t.certificate.title}
            linkTitle={t.certificate.linkTitle}
            body={t.certificate.body}
            visual={<CertificateCard />}
          />
          <Tile
            href="/transparency/dashboard"
            title={t.dashboard.title}
            linkTitle={links.dashboard.title}
            body={t.dashboard.body}
            visual={<LiveBars label={liveLabel} />}
            className="md:col-span-2"
          />
          <Tile
            href="/waqf/register-asset"
            title={t.waqf.title}
            linkTitle={links.waqfRegister.title}
            body={t.waqf.body}
            visual={<WaqfBelt />}
            className="lg:col-span-2"
          />
          <Tile
            href="/zakat/corporate"
            title={t.corporate.title}
            linkTitle={links.corporate.title}
            body={t.corporate.body}
            visual={<BusinessGrid />}
            className="lg:col-span-2"
          />
        </div>
      </div>
    </section>
  );
}
