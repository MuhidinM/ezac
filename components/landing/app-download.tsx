"use client";

import { useId, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon, CircleCheckIcon, DownloadIcon } from "lucide-react";

import { CITIZEN_APP_DOWNLOAD_URL, CITIZEN_APP_SCREENS } from "@/lib/constants/app-download";
import { LocalizedLink, useI18n } from "@/lib/i18n/client";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";

type Strings = Dictionary["home"]["app"];

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";

/**
 * A phone in a titanium frame, showing one app screenshot. `tilt` picks the
 * side the phone turns towards; the frame is thicker on the side facing the
 * viewer so the 3D turn reads as a real edge.
 */
function Phone({ src, tilt, className }: { src: string; tilt: "left" | "right"; className: string }) {
  const turn =
    tilt === "left"
      ? "[transform:perspective(1800px)_rotateY(14deg)_rotateZ(2.5deg)] rtl:[transform:perspective(1800px)_rotateY(-14deg)_rotateZ(-2.5deg)]"
      : "[transform:perspective(1800px)_rotateY(-12deg)_rotateZ(2deg)] rtl:[transform:perspective(1800px)_rotateY(12deg)_rotateZ(-2deg)]";
  const edge = tilt === "left" ? "ps-[9px] pe-[4px]" : "ps-[4px] pe-[9px]";
  const buttonsSide = tilt === "left" ? "-start-[3px]" : "-end-[3px]";

  return (
    <div className={`absolute ${className} ${turn}`}>
      {/* Side buttons (action, volume up, volume down). */}
      <span className={`absolute ${buttonsSide} top-[18%] h-[5%] w-[5px] rounded-full bg-[#8d887f]`} />
      <span className={`absolute ${buttonsSide} top-[26%] h-[9%] w-[5px] rounded-full bg-[#8d887f]`} />
      <span className={`absolute ${buttonsSide} top-[37%] h-[9%] w-[5px] rounded-full bg-[#8d887f]`} />
      <div
        className={`rounded-[3.1rem] bg-[linear-gradient(115deg,#a7a299_0%,#e9e6e0_18%,#8c877e_38%,#d9d6cf_62%,#7f7a71_100%)] py-[4px] shadow-[0_30px_60px_-25px_rgba(0,0,0,0.45)] ${edge}`}
      >
        <div className="rounded-[2.85rem] bg-[#0d0d0d] p-[7px]">
          <div className="relative aspect-[9/19.4] overflow-hidden rounded-[2.45rem] bg-[#f3f1ea]">
            {/* eslint-disable-next-line @next/next/no-img-element -- static app screenshot */}
            <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** The citizen app download card: platforms, a consent tick, platform picker and download. */
export function AppDownload({ t }: { t: Strings }) {
  const { common } = useI18n();
  const [agreed, setAgreed] = useState(false);
  const [showError, setShowError] = useState(false);
  const checkboxRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const [consentBefore, consentAfter = ""] = t.consent.split("{privacy}");
  const privacy = common.footer.links.privacy;

  return (
    <section aria-labelledby={`${id}-title`} className="relative z-10 w-full bg-white">
      <div className="mx-auto max-w-7xl px-4 pt-20 pb-16 sm:px-8">
        <div className="relative isolate overflow-hidden rounded-[2rem] bg-[#f5f5f5] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.22),0_2px_6px_-2px_rgba(0,0,0,0.06)] lg:h-[528px]">
          {/* The grey swoosh behind the phones. Mirrored for right-to-left pages. */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1520 528"
            preserveAspectRatio="xMaxYMax slice"
            className="pointer-events-none absolute inset-0 -z-10 h-full w-full rtl:-scale-x-100"
          >
            <path
              d="M560 600 C 700 470, 790 400, 900 380 L 1060 360 C 1250 345, 1420 330, 1600 170"
              fill="none"
              stroke="#dcdcdc"
              strokeWidth="64"
            />
          </svg>

          <div className="relative px-6 pt-12 pb-10 sm:px-12 sm:pt-16 lg:w-[56%] lg:ps-[6.6%] lg:pe-0 lg:pt-[78px]">
            <h2
              id={`${id}-title`}
              className="text-4xl leading-[1.05] font-semibold tracking-[-0.035em] text-[#111] sm:text-5xl lg:text-[58px]"
            >
              {t.name}
            </h2>
            <p className="mt-3 max-w-xl text-base leading-snug text-[#1a1a1a] sm:text-[19px]">{t.body}</p>

            <h3 className="mt-10 text-lg text-[#111] sm:text-[21px]">{t.platformsLabel}</h3>
            <ul className="mt-3.5 flex flex-wrap gap-2.5">
              <li className="inline-flex items-center gap-2 rounded-md bg-black/[0.065] px-3 py-1.5 text-base text-[#1a1a1a] sm:text-[17px]">
                <CircleCheckIcon aria-hidden="true" className="h-[17px] w-[17px] stroke-[1.75]" />
                {t.platforms.android}
              </li>
            </ul>

            <div className="mt-8 flex items-start gap-4">
              <span className="relative mt-0.5 inline-flex shrink-0">
                <input
                  ref={checkboxRef}
                  id={`${id}-consent`}
                  type="checkbox"
                  checked={agreed}
                  onChange={(event) => {
                    setAgreed(event.target.checked);
                    if (event.target.checked) setShowError(false);
                  }}
                  aria-invalid={showError || undefined}
                  aria-describedby={showError ? `${id}-error` : undefined}
                  className={`peer h-6 w-6 cursor-pointer appearance-none rounded-md border bg-white transition-colors checked:border-[#1c1c1c] checked:bg-[#1c1c1c] ${
                    showError ? "border-red-500" : "border-black/15"
                  } ${FOCUS_RING}`}
                />
                <CheckIcon
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 m-auto hidden h-4 w-4 stroke-3 text-white peer-checked:block"
                />
              </span>
              <label htmlFor={`${id}-consent`} className="max-w-[36rem] text-base leading-relaxed text-[#5c5c5c] sm:text-[17px]">
                {consentBefore}
                <LocalizedLink
                  href="/privacy"
                  title={privacy.title}
                  className={`rounded-sm text-[#3a3a3a] underline decoration-[#9a9a9a] underline-offset-[3px] hover:text-[#111] ${FOCUS_RING}`}
                >
                  {privacy.label}
                </LocalizedLink>
                {consentAfter}
              </label>
            </div>
            {showError ? (
              <p id={`${id}-error`} role="alert" className="mt-2 ps-10 text-sm text-red-600">
                {t.consentError}
              </p>
            ) : null}

            <div className="mt-10 flex flex-col gap-4 sm:flex-row sm:gap-5">
              <div className="relative sm:w-[200px]">
                <label htmlFor={`${id}-platform`} className="sr-only">
                  {t.platformLabel}
                </label>
                <select
                  id={`${id}-platform`}
                  defaultValue="android"
                  className={`h-12 w-full cursor-pointer appearance-none rounded-lg border border-black/10 bg-white ps-5 pe-11 text-[15px] text-[#1a1a1a] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${FOCUS_RING}`}
                >
                  <option value="android">{t.platformOption}</option>
                </select>
                <ChevronDownIcon
                  aria-hidden="true"
                  className="pointer-events-none absolute end-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 stroke-[1.5] text-[#555]"
                />
              </div>
              <a
                href={CITIZEN_APP_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                title={t.downloadTitle}
                onClick={(event) => {
                  if (agreed) return;
                  event.preventDefault();
                  setShowError(true);
                  checkboxRef.current?.focus();
                }}
                className={`inline-flex h-12 items-center justify-center gap-2.5 rounded-lg bg-[#1c1c1c] px-11 text-[17px] font-medium text-white transition-colors hover:bg-black ${FOCUS_RING}`}
              >
                <DownloadIcon aria-hidden="true" className="h-[18px] w-[18px] stroke-2" />
                {t.download}
                <span className="sr-only"> {t.downloadNote}</span>
              </a>
            </div>
          </div>

          {/* Two phones, cropped by the card's bottom edge. */}
          <div
            role="img"
            aria-label={t.previewLabel}
            className="relative h-[380px] overflow-hidden sm:h-[440px] lg:absolute lg:inset-0 lg:h-auto"
          >
            <Phone
              src={CITIZEN_APP_SCREENS.home}
              tilt="left"
              className="top-6 start-[calc(50%-170px)] w-[220px] sm:w-[250px] lg:start-[57.4%] lg:top-[138px] lg:w-[298px]"
            />
            <Phone
              src={CITIZEN_APP_SCREENS.signIn}
              tilt="right"
              className="top-[120px] start-[calc(50%+10px)] w-[190px] sm:w-[215px] lg:start-[74.8%] lg:top-[292px] lg:w-[262px]"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
