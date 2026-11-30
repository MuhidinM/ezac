import { CopyCheck, Sprout, Star, Zap } from "lucide-react";

import { Badge, type BadgeTone } from "@/components/ui/badge";
import { type EeRowAnswers, eeReasonText, eeRowSummary } from "@/lib/backoffice/economic-empowerment";
import { formatEtb } from "@/lib/backoffice/format";
import { labelFor, POOL_TRACK } from "@/lib/backoffice/options";
import { FALLBACK_SCORE_MAX } from "@/lib/backoffice/score-max";
import type {
  AssessmentStatus,
  DuplicateStatus,
  EeReadiness,
  LifecycleStatus,
  PoolStatus,
  PoolTrack,
  RiskCategory,
  WhitelistEffect,
} from "@/lib/api/backoffice-types";
import { usePortalT } from "@/lib/i18n/portal-client";
import { cn } from "@/lib/utils";

const LIFECYCLE: Record<LifecycleStatus, { label: string; tone: BadgeTone }> = {
  PENDING_ASSESSMENT: { label: "Pending assessment", tone: "neutral" },
  UNDER_ASSESSMENT: { label: "Under assessment", tone: "info" },
  ASSESSED: { label: "Assessed", tone: "navy" },
  ACTIVE: { label: "Active", tone: "success" },
  INACTIVE: { label: "Inactive", tone: "neutral" },
  GRADUATED: { label: "Graduated", tone: "violet" },
  EXITED: { label: "Exited", tone: "neutral" },
};

export const ASSESSMENT_STATUS: Record<AssessmentStatus, { label: string; tone: BadgeTone }> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  SUBMITTED: { label: "Submitted", tone: "info" },
  RETURNED: { label: "Returned", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  DEFERRED: { label: "Deferred", tone: "warning" },
  REJECTED: { label: "Rejected", tone: "danger" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
};

const RISK: Record<RiskCategory, { label: string; tone: BadgeTone; bar: string }> = {
  HIGH: { label: "High", tone: "danger", bar: "bg-rose-500" },
  MEDIUM: { label: "Medium", tone: "warning", bar: "bg-amber-500" },
  LOW: { label: "Low", tone: "success", bar: "bg-emerald-500" },
};

export function LifecycleBadge({ status }: { status?: LifecycleStatus | null }) {
  if (!status) return <span className="text-black/60">—</span>;
  const meta = LIFECYCLE[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export function AssessmentStatusBadge({ status }: { status?: AssessmentStatus | null }) {
  const { t } = usePortalT();
  if (!status) return <span className="text-black/60">—</span>;
  const meta = ASSESSMENT_STATUS[status] ?? { label: status, tone: "neutral" as const };
  const labels: Readonly<Record<string, string>> = t.statuses.assessment;
  return <Badge tone={meta.tone}>{labels[status] ?? meta.label}</Badge>;
}

/** HIGH red, MEDIUM amber, LOW green; grey "Not assessed" when missing. */
export function RiskBadge({ risk }: { risk?: RiskCategory | null }) {
  const { t } = usePortalT();
  if (!risk) return <Badge tone="neutral">{t.statuses.risk.none}</Badge>;
  const meta = RISK[risk];
  const labels: Readonly<Record<string, string>> = t.statuses.risk;
  return (
    <Badge tone={meta.tone}>
      <span className={cn("size-1.5 rounded-full", meta.bar)} />
      {labels[risk] ?? `${meta.label} need`}
    </Badge>
  );
}

export function DuplicateBadge({ status }: { status?: DuplicateStatus | null }) {
  if (status === "POTENTIAL") {
    return (
      <Badge tone="warning">
        <CopyCheck />
        Possible duplicate
      </Badge>
    );
  }
  if (status === "CONFIRMED_DUPLICATE") {
    return <Badge tone="danger">Confirmed duplicate</Badge>;
  }
  return null;
}

/**
 * "196 / 270" with a thin bar tinted by risk. Pass the row's own maxScore,
 * or the live maximum from useScoreMax when the row has none; the fixed
 * fallback is only for the moment before either is known.
 */
export function ScoreMeter({
  score,
  max,
  risk,
  size = "sm",
}: {
  score?: number | null;
  max?: number | null;
  risk?: RiskCategory | null;
  size?: "sm" | "lg";
}) {
  if (score === null || score === undefined) {
    return <span className="text-sm text-black/60">—</span>;
  }
  const total = max || FALLBACK_SCORE_MAX;
  const percent = Math.max(0, Math.min(100, (score / total) * 100));
  const bar = risk ? RISK[risk].bar : "bg-navy";

  return (
    <div className={size === "lg" ? "w-full" : "w-28"}>
      <p
        className={cn(
          "font-semibold text-navy tabular-nums",
          size === "lg" ? "text-4xl tracking-tight" : "text-sm",
        )}
      >
        {score}
        <span className={cn("font-normal text-black/60", size === "lg" ? "text-xl" : "text-xs")}>
          {" "}
          / {total}
        </span>
      </p>
      <div
        className={cn(
          "mt-1.5 overflow-hidden rounded-full bg-black/[0.07]",
          size === "lg" ? "h-2" : "h-1",
        )}
      >
        <div className={cn("h-full rounded-full", bar)} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export const POOL_STATUS: Record<PoolStatus, { label: string; tone: BadgeTone }> = {
  AWAITING_POOL: { label: "Awaiting pool", tone: "violet" },
  POOLED: { label: "Pooled", tone: "success" },
  DECLINED: { label: "Pool declined", tone: "neutral" },
  REMOVED: { label: "Removed from pool", tone: "neutral" },
  DISBURSED: { label: "Paid out", tone: "brand" },
};

export function PoolStatusBadge({ status }: { status?: PoolStatus | null }) {
  if (!status) return null;
  const meta = POOL_STATUS[status] ?? { label: status, tone: "neutral" as const };
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

const EE_READINESS_TONE: Record<EeReadiness, BadgeTone> = {
  READY: "success",
  NEEDS_TRAINING: "warning",
  NOT_SUITABLE: "neutral",
  NOT_INTERESTED: "neutral",
};

/**
 * Economic empowerment readiness, set by the backend at submit; it never
 * changes the need score. `reasons` are the backend's codes (RR 25.3), shown
 * in words as a tooltip; `EeReadinessDetail` lists them.
 */
export function EeReadinessBadge({ readiness, reasons }: { readiness?: EeReadiness | null; reasons?: string[] }) {
  const { t, format, options } = usePortalT();
  if (!readiness) return null;
  const words = (reasons ?? []).map((code) => eeReasonText(code, t.eeReadiness));
  return (
    <Badge tone={EE_READINESS_TONE[readiness] ?? "neutral"} title={words.length ? words.join("; ") : undefined}>
      <Sprout />
      {format(t.statuses.eeReadiness, { readiness: labelFor(options.eeReadiness, readiness) })}
    </Badge>
  );
}

/** A list or pool row's EE answers in one line ("Agriculture · Group · ETB 15,000"), or nothing. */
export function EeRowAnswersLine({ row }: { row: EeRowAnswers }) {
  const { options } = usePortalT();
  const text = eeRowSummary(
    row,
    {
      activity: (value) => labelFor(options.eeActivityType, value),
      mode: (value) => labelFor(options.eePreferredMode, value),
    },
    (value) => formatEtb(value),
  );
  return text ? <span className="text-xs text-black/60">{text}</span> : null;
}

/** The readiness badge with its reasons (codes) in words underneath. */
export function EeReadinessDetail({ readiness, reasons }: { readiness: EeReadiness; reasons: string[] }) {
  const { t } = usePortalT();
  return (
    <div className="space-y-1.5">
      <EeReadinessBadge readiness={readiness} />
      {reasons.length > 0 ? (
        <ul className="list-disc space-y-0.5 ps-5 text-xs text-black/60">
          {reasons.map((reason) => (
            <li key={reason}>{eeReasonText(reason, t.eeReadiness)}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * The 30/70 track of a pooled household or a payout (RR 25.3). Rows from
 * before the track existed count as Direct assistance, as the backend
 * backfilled them; pass `showDefault={false}` to hide it then.
 */
export function TrackBadge({ track, showDefault = true }: { track?: PoolTrack | null; showDefault?: boolean }) {
  if (!track && !showDefault) return null;
  const value = track ?? "DIRECT_ASSISTANCE";
  return (
    <Badge tone={value === "ECONOMIC_EMPOWERMENT" ? "info" : "neutral"}>
      {value === "ECONOMIC_EMPOWERMENT" ? <Sprout /> : null}
      {labelFor(POOL_TRACK, value)}
    </Badge>
  );
}

/** Whitelist marks a known need; it never changes the score. */
export function WhitelistBadge({ effect }: { effect?: WhitelistEffect | null }) {
  if (effect === "FAST_TRACK") {
    return (
      <Badge tone="danger">
        <Zap />
        Fast track
      </Badge>
    );
  }
  if (effect === "PRIORITY") {
    return (
      <Badge tone="warning">
        <Star />
        Priority
      </Badge>
    );
  }
  return null;
}
