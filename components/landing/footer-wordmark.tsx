"use client";

import { useEffect, useId, useRef, useState } from "react";

const VIEW_W = 300;
const VIEW_H = 92;
const WORD = "EZAC";

/**
 * The large outlined "EZAC" at the foot of the footer. Decoration only.
 * - The outline draws itself in the first time it scrolls into view, then a
 *   faint fill settles in (globals.css: wordmark-draw, wordmark-fill).
 * - With a mouse, a soft spotlight follows the cursor and paints the outline
 *   in the brand colours (green, orange, navy).
 * Reduced motion shows the finished outline and no spotlight; touch screens
 * get no spotlight either (there is no cursor to follow).
 */
export function FooterWordmark() {
  const id = useId().replace(/:/g, "");
  const svgRef = useRef<SVGSVGElement>(null);
  const [drawn, setDrawn] = useState(false);
  const [spot, setSpot] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setDrawn(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  function onPointerMove(event: React.PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    setSpot({
      x: ((event.clientX - box.left) / box.width) * VIEW_W,
      y: ((event.clientY - box.top) / box.height) * VIEW_H,
    });
  }

  const text = {
    x: "50%",
    y: VIEW_H - 4,
    textAnchor: "middle" as const,
    fontSize: 118,
    className: "font-serif-display",
    style: { letterSpacing: "-2px" },
  };

  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setSpot(null)}
      data-drawn={drawn || undefined}
      className="group/wordmark block h-auto w-full select-none"
    >
      <defs>
        <linearGradient id={`${id}-paint`} x1="0" y1="0" x2={VIEW_W} y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#007050" />
          <stop offset="50%" stopColor="#e18f35" />
          <stop offset="100%" stopColor="#001539" />
        </linearGradient>
        <radialGradient
          id={`${id}-spot`}
          gradientUnits="userSpaceOnUse"
          cx={spot?.x ?? -200}
          cy={spot?.y ?? -200}
          r={70}
        >
          <stop offset="0%" stopColor="white" />
          <stop offset="100%" stopColor="black" />
        </radialGradient>
        <mask id={`${id}-mask`}>
          <rect width={VIEW_W} height={VIEW_H} fill={`url(#${id}-spot)`} />
        </mask>
      </defs>

      {/* The base outline: drawn in, then a whisper of fill. */}
      <text
        {...text}
        fill="#001539"
        stroke="#001539"
        strokeWidth={0.45}
        strokeDasharray={1000}
        className={`${text.className} [fill-opacity:0] [stroke-dashoffset:1000] [stroke-opacity:0.22] group-data-drawn/wordmark:animate-[wordmark-draw_2.6s_cubic-bezier(0.65,0,0.35,1)_forwards,wordmark-fill_1.2s_ease-out_2.2s_forwards] motion-reduce:[fill-opacity:0.03] motion-reduce:[stroke-dashoffset:0] motion-reduce:animate-none!`}
      >
        {WORD}
      </text>

      {/* The spotlight: the same outline in brand colours, shown only near the cursor. */}
      <text
        {...text}
        fill="none"
        stroke={`url(#${id}-paint)`}
        strokeWidth={0.8}
        mask={`url(#${id}-mask)`}
        className={`${text.className} opacity-0 transition-opacity duration-300 group-hover/wordmark:opacity-100 motion-reduce:hidden`}
      >
        {WORD}
      </text>
    </svg>
  );
}
