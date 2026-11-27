import { CATEGORICAL } from "@/components/charts/palette";
import { formatCount } from "@/lib/backoffice/format";
import { cn } from "@/lib/utils";
import { rowShares, type SplitStatus, splitStatus, type TrackSplitRow } from "@/lib/zakat/track";

export type SplitPart = {
  key: string;
  label: string;
  value: number;
  /** Override the categorical slot (semantic sets: need level, status). */
  color?: string;
};

/**
 * One whole split into parts: a segmented bar (2px gaps, rounded ends) with
 * the parts listed underneath, each with its swatch, count and share. The
 * list carries every figure, so the bar itself needs no text; it is named for
 * screen readers. Parts at zero draw nothing but stay in the list.
 */
export function SplitBar({
  parts,
  size = "thin",
  emptyText = "No data yet.",
  formatValue = (value) => formatCount(value),
  columns = 1,
  label,
}: {
  parts: SplitPart[];
  /** "tall" (24px) for a bar that stands alone; "thin" (10px) above a list. */
  size?: "thin" | "tall";
  emptyText?: string;
  formatValue?: (value: number) => string;
  /** Lay the list out in 1 or 2 columns. */
  columns?: 1 | 2;
  /** Names the bar for screen readers. */
  label: string;
}) {
  const styled = parts.map((part, index) => ({ ...part, color: part.color ?? CATEGORICAL[index % CATEGORICAL.length] }));
  const total = styled.reduce((sum, part) => sum + part.value, 0);
  if (total === 0) return <p className="py-6 text-center text-sm text-black/60">{emptyText}</p>;
  const share = (value: number) => Math.round((value / total) * 100);
  const summary = `${label}: ${styled.map((part) => `${part.label} ${formatValue(part.value)} (${share(part.value)}%)`).join(", ")}`;

  return (
    <div className="space-y-4">
      <div
        role="img"
        aria-label={summary}
        className={cn("flex w-full gap-[2px]", size === "tall" ? "h-6" : "h-2.5")}
      >
        {styled
          .filter((part) => part.value > 0)
          .map((part) => (
            <span
              key={part.key}
              title={`${part.label}: ${formatValue(part.value)} (${share(part.value)}%)`}
              className="h-full min-w-[3px] first:rounded-s-full last:rounded-e-full transition-opacity hover:opacity-80"
              style={{ flexGrow: part.value, flexBasis: 0, backgroundColor: part.color }}
            />
          ))}
      </div>
      <ul className={cn("grid gap-x-6 gap-y-2", columns === 2 && "sm:grid-cols-2")}>
        {styled.map((part) => (
          <li key={part.key} className="flex items-center gap-2 text-sm">
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: part.color }} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-black/70">{part.label}</span>
            <span className="font-medium text-navy tabular-nums">{formatValue(part.value)}</span>
            <span className="w-10 text-right text-xs text-black/60 tabular-nums">{share(part.value)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const SPLIT_STATUS_TEXT: Record<SplitStatus, { label: string; className: string }> = {
  "on-target": { label: "On target", className: "text-emerald-700" },
  under: { label: "Below target", className: "text-amber-700" },
  over: { label: "Above target", className: "text-amber-700" },
};

function ShareLine({ label, actual, target, detail }: { label: string; actual: number | null; target: number; detail?: string }) {
  const status = splitStatus(actual, target);
  const clamp = (value: number) => Math.min(100, Math.max(0, value));
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="text-black/70">{label}</span>
        <span className="tabular-nums">
          {actual === null ? (
            <span className="text-black/60">No paid payouts</span>
          ) : (
            <>
              <span className="font-semibold text-navy">{actual}% EE</span>
              {status ? (
                <span className={cn("ml-2 text-xs font-medium", SPLIT_STATUS_TEXT[status].className)}>{SPLIT_STATUS_TEXT[status].label}</span>
              ) : null}
            </>
          )}
        </span>
      </div>
      <div
        role="img"
        aria-label={`${label}: ${actual === null ? "no paid payouts" : `${actual}% economic empowerment`}, target ${target}%`}
        className="relative h-2.5 w-full rounded-full bg-black/[0.06]"
      >
        {actual !== null && actual > 0 ? (
          <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${clamp(actual)}%`, backgroundColor: CATEGORICAL[0] }} />
        ) : null}
        <span
          aria-hidden="true"
          title={`Target ${target}%`}
          className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-navy"
          style={{ left: `calc(${clamp(target)}% - 1px)` }}
        />
      </div>
      {detail ? <p className="text-xs text-black/60 tabular-nums">{detail}</p> : null}
    </div>
  );
}

/**
 * The 30/70 split: the Economic empowerment share of paid payouts by amount
 * and by count, each against the target (the dark tick). More than 5 points
 * off reads "Below/Above target", as the backend warns.
 */
export function TrackSplitMeter({
  total,
  target,
  formatAmount = (value) => formatCount(value),
}: {
  total: TrackSplitRow | null | undefined;
  target: number;
  formatAmount?: (value: number) => string;
}) {
  const shares = rowShares(total);
  const detail = (ee: number, direct: number, format: (value: number) => string) => `EE ${format(ee)} · Direct ${format(direct)}`;
  return (
    <div className="space-y-4">
      <ShareLine
        label="By amount paid"
        actual={shares.byAmount}
        target={target}
        detail={total ? detail(total.ee?.amountEtb ?? 0, total.direct?.amountEtb ?? 0, formatAmount) : undefined}
      />
      <ShareLine
        label="By payouts"
        actual={shares.byCount}
        target={target}
        detail={total ? detail(total.ee?.count ?? 0, total.direct?.count ?? 0, (value) => formatCount(value)) : undefined}
      />
      <p className="text-xs text-black/60">
        Target: {target}% Economic empowerment, {100 - target}% Direct assistance.
      </p>
    </div>
  );
}
