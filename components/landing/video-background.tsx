"use client";

import { useEffect, useRef } from "react";

import { useFastConnection, useIdleAfterLoad, useMediaQuery } from "./use-deferred-load";

// Self-hosted, silent re-encodes of the hero clip (H.264, faststart):
// desktop 1920x1072 (~2.7 MB), phones a 4:5 centre crop at 720x900 (~0.6 MB).
const SOURCES = {
  desktop: { video: "/videos/hero-desktop.mp4", poster: "/videos/hero-desktop-poster.webp" },
  mobile: { video: "/videos/hero-mobile.mp4", poster: "/videos/hero-mobile-poster.webp" },
} as const;
const FADE_DURATION = 0.5;

const LARGE_SCREEN = "(min-width: 1024px)";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/**
 * Decoration only, so it loads only where it's cheap: no reduced-motion
 * preference and a fast enough connection without data saver. Phones get the small
 * portrait crop, large screens the wide cut. Even then the <video> element
 * (and its download) is only created after the page has loaded and the
 * browser is idle, so it never competes with the page's own content.
 * Everyone else keeps the plain background.
 */
export function VideoBackground() {
  const largeScreen = useMediaQuery(LARGE_SCREEN);
  const reducedMotion = useMediaQuery(REDUCED_MOTION);
  // The phone cut is small enough for a 3G connection; the wide one needs 4G.
  const fastConnection = useFastConnection(largeScreen ? "4g" : "3g");
  const allowed = !reducedMotion && fastConnection;
  const idle = useIdleAfterLoad(allowed);

  return (
    <div className="pointer-events-none absolute inset-0 z-0">
      {allowed && idle ? <LoopingVideo key={largeScreen ? "desktop" : "mobile"} source={SOURCES[largeScreen ? "desktop" : "mobile"]} /> : null}
      <div className="absolute inset-0 bg-linear-to-b from-white via-transparent to-white" />
    </div>
  );
}

function LoopingVideo({ source }: { source: { video: string; poster: string } }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let frame: number | null = null;

    // Fade in at the start of each loop and out before the end, while playing only.
    const tick = () => {
      const { duration, currentTime } = video;
      if (!Number.isNaN(duration) && duration > 0) {
        let opacity = 1;
        if (currentTime < FADE_DURATION) {
          opacity = currentTime / FADE_DURATION;
        } else if (currentTime > duration - FADE_DURATION) {
          opacity = (duration - currentTime) / FADE_DURATION;
        }
        video.style.opacity = String(Math.max(0, Math.min(1, opacity)));
      }
      frame = requestAnimationFrame(tick);
    };
    const startFading = () => {
      if (frame === null) frame = requestAnimationFrame(tick);
    };
    const stopFading = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    };

    // preload="none": nothing downloads until play() asks for it.
    const play = () => {
      if (!document.hidden) video.play().catch(() => {});
    };
    // Pause while the tab is hidden; resume when it's back.
    const onVisibility = () => (document.hidden ? video.pause() : play());

    play();
    video.addEventListener("playing", startFading);
    video.addEventListener("pause", stopFading);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stopFading();
      video.pause();
      video.removeEventListener("playing", startFading);
      video.removeEventListener("pause", stopFading);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <video
      ref={videoRef}
      src={source.video}
      poster={source.poster}
      muted
      playsInline
      loop
      preload="none"
      aria-hidden="true"
      tabIndex={-1}
      className="absolute inset-x-0 bottom-0 h-auto w-full object-cover opacity-0 transition-opacity"
    />
  );
}
