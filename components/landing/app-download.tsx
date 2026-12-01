import { DownloadIcon } from "lucide-react";

import { CITIZEN_APP_DOWNLOAD_URL, CITIZEN_APP_SCREENS } from "@/lib/constants/app-download";
import type { Dictionary } from "@/lib/i18n/dictionaries/en";

type Strings = Dictionary["home"]["app"];

const FOCUS_RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2";

/**
 * A phone in a titanium frame, showing one app screenshot. `tilt` picks the
 * side the phone turns towards; the frame is thicker on the side facing the
 * viewer so the 3D turn reads as a real edge. The outer layer floats and
 * lifts on hover; the inner one holds the tilt, so the two transforms never
 * overwrite each other.
 */
function Phone({ src, tilt, delay, className }: {
  src: string;
  tilt: "left" | "right";
  delay: string;
  className: string;
}) {
  const turn =
    tilt === "left"
      ? "[transform:perspective(1800px)_rotateY(14deg)_rotateZ(2.5deg)] rtl:[transform:perspective(1800px)_rotateY(-14deg)_rotateZ(-2.5deg)] group-hover:[transform:perspective(1800px)_rotateY(8deg)_rotateZ(1deg)_translateY(-14px)] rtl:group-hover:[transform:perspective(1800px)_rotateY(-8deg)_rotateZ(-1deg)_translateY(-14px)]"
      : "[transform:perspective(1800px)_rotateY(-12deg)_rotateZ(2deg)] rtl:[transform:perspective(1800px)_rotateY(12deg)_rotateZ(-2deg)] group-hover:[transform:perspective(1800px)_rotateY(-6deg)_rotateZ(0.5deg)_translateY(-22px)] rtl:group-hover:[transform:perspective(1800px)_rotateY(6deg)_rotateZ(-0.5deg)_translateY(-22px)]";
  const edge = tilt === "left" ? "ps-[9px] pe-[4px]" : "ps-[4px] pe-[9px]";
  const buttonsSide = tilt === "left" ? "-start-[3px]" : "-end-[3px]";

  return (
    <div className={`absolute ${className} animate-[phone-float_7s_ease-in-out_infinite] motion-reduce:animate-none`} style={{ animationDelay: delay }}>
      <div className={`relative transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${turn}`}>
        {/* Side buttons (action, volume up, volume down). */}
        <span className={`absolute ${buttonsSide} top-[18%] h-[5%] w-[5px] rounded-full bg-[#8d887f]`} />
        <span className={`absolute ${buttonsSide} top-[26%] h-[9%] w-[5px] rounded-full bg-[#8d887f]`} />
        <span className={`absolute ${buttonsSide} top-[37%] h-[9%] w-[5px] rounded-full bg-[#8d887f]`} />
        <div
          className={`rounded-[3.1rem] bg-[linear-gradient(115deg,#a7a299_0%,#e9e6e0_18%,#8c877e_38%,#d9d6cf_62%,#7f7a71_100%)] py-[4px] shadow-[0_30px_60px_-25px_rgba(0,0,0,0.45)] transition-shadow duration-700 group-hover:shadow-[0_45px_80px_-30px_rgba(0,0,0,0.5)] ${edge}`}
        >
          <div className="rounded-[2.85rem] bg-[#0d0d0d] p-[7px]">
            <div className="relative aspect-[9/19.4] overflow-hidden rounded-[2.45rem] bg-[#f3f1ea]">
              {/* eslint-disable-next-line @next/next/no-img-element -- static app screenshot */}
              <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-top" />
              {/* Glass sheen that sweeps across on hover. */}
              <span className="pointer-events-none absolute inset-0 -translate-x-full bg-[linear-gradient(105deg,transparent_35%,rgba(255,255,255,0.35)_50%,transparent_65%)] transition-transform duration-1000 group-hover:translate-x-full motion-reduce:hidden" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The citizen app download card: name, note and one download button, beside two app screenshots. */
export function AppDownload({ t }: { t: Strings }) {
  return (
    <section aria-labelledby="app-download-title" className="relative z-10 w-full bg-white">
      <div className="mx-auto max-w-7xl px-4 pt-20 pb-16 sm:px-8">
        <div className="group relative isolate flex flex-col overflow-hidden rounded-[2rem] bg-[#f5f5f5] shadow-[0_24px_60px_-28px_rgba(0,0,0,0.22),0_2px_6px_-2px_rgba(0,0,0,0.06)] lg:h-[460px]">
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

          {/* Two phones, cropped by the card's bottom edge. They never take clicks:
              on wide screens this layer covers the whole card. */}
          <div
            role="img"
            aria-label={t.previewLabel}
            className="pointer-events-none relative order-last h-[380px] overflow-hidden sm:h-[440px] lg:absolute lg:inset-0 lg:h-auto"
          >
            <Phone
              src={CITIZEN_APP_SCREENS.home}
              tilt="left"
              delay="0s"
              className="top-6 start-[calc(50%-170px)] w-[220px] sm:w-[250px] lg:start-[57.4%] lg:top-[110px] lg:w-[298px]"
            />
            <Phone
              src={CITIZEN_APP_SCREENS.signIn}
              tilt="right"
              delay="-3.5s"
              className="top-[120px] start-[calc(50%+10px)] w-[190px] sm:w-[215px] lg:start-[74.8%] lg:top-[250px] lg:w-[262px]"
            />
          </div>

          <div className="relative z-10 px-6 pt-12 pb-10 sm:px-12 sm:pt-16 lg:flex lg:h-full lg:w-[54%] lg:flex-col lg:justify-center lg:ps-[6.6%] lg:pe-0 lg:pt-0 lg:pb-0">
            <h2
              id="app-download-title"
              className="text-4xl leading-[1.05] font-semibold tracking-[-0.035em] text-[#111] sm:text-5xl lg:text-[58px]"
            >
              {t.name}
            </h2>
            <p className="mt-4 max-w-xl text-base leading-snug text-[#1a1a1a] sm:text-[19px]">{t.body}</p>

            <a
              href={CITIZEN_APP_DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              title={t.downloadTitle}
              className={`group/btn mt-10 inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-lg bg-[#1c1c1c] px-11 text-[17px] font-medium text-white shadow-[0_8px_20px_-8px_rgba(0,0,0,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:bg-black hover:shadow-[0_14px_28px_-10px_rgba(0,0,0,0.55)] active:translate-y-0 sm:w-fit ${FOCUS_RING}`}
            >
              <DownloadIcon
                aria-hidden="true"
                className="h-[18px] w-[18px] stroke-2 transition-transform duration-300 group-hover/btn:translate-y-0.5"
              />
              {t.download}
              <span className="sr-only"> {t.downloadNote}</span>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
