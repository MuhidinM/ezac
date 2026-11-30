"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { formatCode } from "@/lib/beneficiary/code";
import { copyToClipboard } from "@/lib/clipboard";
import { cn } from "@/lib/utils";

/**
 * A household code (BIN) in its readable grouping, with a copy button.
 * Inline (spans only), so it fits in a sentence, a table cell or a header.
 * Shows "—" when there is no code.
 */
export function HouseholdCode({
  code,
  label,
  size = "sm",
  className,
}: {
  code: string | null | undefined;
  /** Text before the code, e.g. "BIN". */
  label?: string;
  size?: "sm" | "lg";
  className?: string;
}) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const value = code?.trim() ? formatCode(code) : "";
  if (!value) return <span className={cn("text-black/60", className)}>—</span>;

  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap", className)}>
      {label ? <span className="text-black/60">{label}</span> : null}
      <span
        className={cn(
          "font-mono font-semibold tracking-wide text-navy",
          size === "lg" ? "text-base" : "text-sm",
        )}
      >
        {value}
      </span>
      <button
        type="button"
        onClick={async (event) => {
          // Rows and cards around the code may be links.
          event.preventDefault();
          event.stopPropagation();
          setCopied(await copyToClipboard(value));
        }}
        className="inline-flex size-6 items-center justify-center rounded-md text-black/50 transition hover:bg-black/[0.05] hover:text-navy focus-visible:outline-2 focus-visible:outline-brand"
        aria-label={copied ? `Copied ${value}` : `Copy household code ${value}`}
        title={copied === false ? "Copying didn't work. Select the code and copy it." : copied ? "Copied" : "Copy"}
      >
        {copied ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
      </button>
    </span>
  );
}
