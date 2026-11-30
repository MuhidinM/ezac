"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, RotateCw, Send, TriangleAlert } from "lucide-react";

import { FieldSection, SelectField, TextAreaField } from "@/components/assessment/fields";
import { ScoreBreakdown, ScoreHeadline } from "@/components/assessment/score-breakdown";
import { EeReadinessDetail } from "@/components/backoffice/status-badges";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { Button } from "@/components/ui/button";
import type {
  Assessment,
  AssessmentValidation,
  OfficerRecommendation,
  SubmitAssessmentBody,
} from "@/lib/api/backoffice-types";
import { apiClient } from "@/lib/api/client";
import { ApiError, fieldErrorMap } from "@/lib/api/errors";
import { warningText } from "@/lib/api/error-text";
import {
  fieldLabel,
  issueText,
  recommendationReasonOf,
  stepForField,
  stepsIn,
  type StepId,
} from "@/lib/backoffice/assessment-steps";
import { eeReasonCodes } from "@/lib/backoffice/economic-empowerment";
import { labelFor } from "@/lib/backoffice/options";
import { usePortalT } from "@/lib/i18n/portal-client";
import { SIGNED_OUT_KEY } from "@/lib/auth/client-session";

const MIN_DISAGREE_REASON = 20;

/**
 * The recommendation, reason and warning comments aren't part of the draft
 * (they are sent with the submission), so they are kept for this tab to
 * survive moving between steps and reloading.
 */
type SubmitInputs = {
  recommendation: OfficerRecommendation | null;
  reason: string;
  acknowledgements: Record<string, string>;
};

const STORAGE_PREFIX = "ezac_assessment_submit_";

function storageKey(assessmentId: string) {
  return `${STORAGE_PREFIX}${assessmentId}`;
}

/** When this browser last signed out (any tab, any way), from client-session's broadcast key. */
function lastSignOut(): number {
  try {
    return Number(window.localStorage.getItem(SIGNED_OUT_KEY)) || 0;
  } catch {
    return 0;
  }
}

function readSubmitInputs(assessmentId: string): Partial<SubmitInputs> | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(assessmentId));
    const value = raw ? (JSON.parse(raw) as unknown) : null;
    if (!value || typeof value !== "object") return null;
    // Inputs typed before a sign-out (the menu, the idle timer, an ended
    // session) belong to the person who signed out: on a shared PC the next
    // person must not inherit them.
    const savedAt = Number((value as { savedAt?: unknown }).savedAt) || 0;
    if (savedAt <= lastSignOut()) {
      clearSubmitInputs(assessmentId);
      return null;
    }
    return value as Partial<SubmitInputs>;
  } catch {
    return null;
  }
}

function writeSubmitInputs(assessmentId: string, inputs: SubmitInputs) {
  try {
    window.sessionStorage.setItem(storageKey(assessmentId), JSON.stringify({ ...inputs, savedAt: Date.now() }));
  } catch {
    // Storage blocked: the inputs just don't survive a reload.
  }
}

/** Forget the kept inputs (after submitting, or when the session ends). */
export function clearSubmitInputs(assessmentId: string) {
  try {
    window.sessionStorage.removeItem(storageKey(assessmentId));
  } catch {
    // Nothing was kept.
  }
}

/** Forget the kept inputs of every assessment in this tab (at sign-out). */
export function clearAllSubmitInputs() {
  try {
    const store = window.sessionStorage;
    const keys: string[] = [];
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) store.removeItem(key);
  } catch {
    // Nothing was kept.
  }
}

export function StepSubmit({
  assessment,
  validation,
  isValidating,
  onGoToStep,
  onEditBasicDetails,
  onRetryValidation,
  onSubmitted,
}: {
  assessment: Assessment;
  validation: AssessmentValidation | null;
  isValidating: boolean;
  onGoToStep: (step: StepId) => void;
  onEditBasicDetails: () => void;
  /** Runs the completeness check again after it failed. */
  onRetryValidation: () => Promise<void>;
  onSubmitted: (assessment: Assessment) => void;
}) {
  const { t: all, format, options, errorText, fieldErrorText } = usePortalT();
  const t = all.review;
  const preview = validation?.scorePreview ?? null;
  const systemRecommendation = preview?.preliminaryRecommendation ?? null;

  // What this tab kept wins over what was last submitted (a returned assessment).
  const [kept] = useState(() => readSubmitInputs(assessment.id));
  const [recommendation, setRecommendation] = useState<OfficerRecommendation | null>(
    kept?.recommendation ?? assessment.recommendation?.officerRecommendation ?? null,
  );
  const [reason, setReason] = useState(
    (typeof kept?.reason === "string" && kept.reason) || (recommendationReasonOf(assessment) ?? ""),
  );
  const [acknowledgements, setAcknowledgements] = useState<Record<string, string>>(() => ({
    ...assessment.warningAcknowledgements,
    ...kept?.acknowledgements,
  }));
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // The wizard's re-checks keep isValidating false (they keep the old result on
  // screen), so the Retry button tracks its own request.
  const [isRetrying, setIsRetrying] = useState(false);

  async function retryValidation() {
    setIsRetrying(true);
    try {
      await onRetryValidation();
    } finally {
      setIsRetrying(false);
    }
  }

  useEffect(() => {
    writeSubmitInputs(assessment.id, { recommendation, reason, acknowledgements });
  }, [assessment.id, recommendation, reason, acknowledgements]);

  if (isValidating && !validation) {
    return <div className="h-64 animate-pulse rounded-xl bg-black/[0.04]" />;
  }
  if (!validation) {
    return (
      <InlineAlert
        action={
          <Button type="button" variant="outline" size="sm" onClick={() => void retryValidation()} loading={isRetrying}>
            <RotateCw />
            {t.retry}
          </Button>
        }
      >
        {t.checkFailed}
      </InlineAlert>
    );
  }

  // Pre-select the system's recommendation until the officer picks one.
  const chosen = recommendation ?? systemRecommendation;
  const disagrees = !!chosen && !!systemRecommendation && chosen !== systemRecommendation;
  const warnings = validation.warnings ?? [];
  const missingComments = warnings.filter((warning) => !acknowledgements[warning.code]?.trim());
  const reasonTooShort = disagrees && reason.trim().length < MIN_DISAGREE_REASON;
  const canSubmit =
    validation.valid && !!chosen && !!reason.trim() && !reasonTooShort && missingComments.length === 0;

  const grouped = new Map<StepId | 0, { field: string; message: string }[]>();
  for (const issue of validation.errors ?? []) {
    const step = stepForField(issue.field);
    grouped.set(step, [...(grouped.get(step) ?? []), issue]);
  }

  async function submit() {
    if (!chosen) return;
    setIsSubmitting(true);
    setError(null);
    setFieldErrors({});
    const body: SubmitAssessmentBody = {
      officerRecommendation: chosen,
      recommendationReason: reason.trim(),
      warningAcknowledgements: Object.fromEntries(
        warnings.map((warning) => [warning.code, acknowledgements[warning.code]?.trim() ?? ""]),
      ),
    };
    try {
      const submitted = await apiClient<Assessment>(
        `/bff/backoffice/assessments/${encodeURIComponent(assessment.id)}/submit`,
        { method: "POST", body: JSON.stringify(body) },
      );
      clearSubmitInputs(assessment.id);
      onSubmitted(submitted);
    } catch (submitError) {
      setError(errorText(submitError, t.submitFailed));
      if (submitError instanceof ApiError) setFieldErrors(fieldErrorMap(submitError.errors, fieldErrorText));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {grouped.size > 0 ? (
        <FieldSection
          title={t.toCompleteTitle}
          description={t.toCompleteDescription}
          aside={<TriangleAlert className="size-5 text-amber-500" />}
        >
          <ul className="divide-y divide-black/[0.06]">
            {[...grouped.entries()]
              .sort(([a], [b]) => a - b)
              .map(([step, issues]) => {
                const title =
                  step === 0 ? t.basicDetails : (stepsIn(all).find((item) => item.id === step)?.title ?? t.other);
                return (
                  <li key={step} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="text-sm font-medium text-navy">{title}</p>
                      <ul className="mt-1 space-y-0.5 text-sm text-black/60">
                        {issues.map((issue) => (
                          <li key={issue.field}>
                            <span className="font-medium text-black/75">{fieldLabel(issue.field, all)}:</span>{" "}
                            {issueText(fieldErrorText(issue), all.validation.required)}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => (step === 0 ? onEditBasicDetails() : onGoToStep(step as StepId))}
                    >
                      {step === 0 ? t.editDetails : t.goToStep}
                      <ArrowRight className="rtl:rotate-180" />
                    </Button>
                  </li>
                );
              })}
          </ul>
        </FieldSection>
      ) : (
        <InlineAlert tone="success" title={t.allCompleteTitle}>
          {t.allCompleteBody}
        </InlineAlert>
      )}

      {preview ? (
        <FieldSection title={t.scoreTitle} description={t.scoreDescription}>
          <div className="space-y-6">
            <ScoreHeadline score={preview} />
            <ScoreBreakdown score={preview} />
          </div>
        </FieldSection>
      ) : null}

      {validation.eeReadinessPreview ? (
        <FieldSection title={all.eeReadiness.expectedTitle} description={all.eeReadiness.expectedDescription}>
          <EeReadinessDetail
            readiness={validation.eeReadinessPreview}
            reasons={eeReasonCodes(validation.eeReadinessReasons)}
          />
        </FieldSection>
      ) : null}

      {warnings.length > 0 ? (
        <FieldSection
          title={t.warningsTitle}
          description={t.warningsDescription}
        >
          <div className="space-y-4">
            {warnings.map((warning) => (
              <TextAreaField
                key={warning.code}
                id={`warning-${warning.code}`}
                label={
                  <span className="flex items-center gap-1.5">
                    <TriangleAlert className="size-3.5 text-amber-500" />
                    {warningText(warning, t.warnings)}
                  </span>
                }
                rows={2}
                value={acknowledgements[warning.code] ?? ""}
                onChange={(value) =>
                  setAcknowledgements((prev) => ({ ...prev, [warning.code]: value ?? "" }))
                }
                error={fieldErrors[`warningAcknowledgements.${warning.code}`]}
                placeholder={t.explainPlaceholder}
                required
              />
            ))}
          </div>
        </FieldSection>
      ) : null}

      <FieldSection title={t.recommendationTitle}>
        <div className="space-y-4">
          {error ? <InlineAlert>{error}</InlineAlert> : null}
          <div className="max-w-sm">
            <SelectField
              id="recommendation"
              label={t.recommendation}
              options={options.officerRecommendation}
              value={chosen}
              onChange={(value) => setRecommendation(value as OfficerRecommendation | null)}
              hint={
                systemRecommendation
                  ? format(t.systemRecommends, {
                      recommendation: labelFor(options.officerRecommendation, systemRecommendation),
                    })
                  : undefined
              }
              error={fieldErrors.officerRecommendation}
              required
            />
          </div>
          <TextAreaField
            id="recommendation-reason"
            label={t.reason}
            value={reason}
            onChange={(value) => setReason(value ?? "")}
            hint={
              disagrees
                ? format(t.disagreeHint, { min: MIN_DISAGREE_REASON, count: reason.trim().length })
                : t.reasonHint
            }
            error={fieldErrors.recommendationReason}
            required
          />
        </div>
      </FieldSection>

      <div className="flex flex-wrap items-center justify-end gap-3 rounded-xl border border-black/[0.06] bg-white px-5 py-4 shadow-xs">
        <p className="me-auto flex items-center gap-2 text-sm text-black/60">
          {canSubmit ? (
            <>
              <CheckCircle2 className="size-4 text-brand" />
              {t.ready}
            </>
          ) : (
            t.incomplete
          )}
        </p>
        <Button onClick={() => void submit()} disabled={!canSubmit} loading={isSubmitting} loadingText={t.submitting}>
          <Send className="rtl:-scale-x-100" />
          {t.submit}
        </Button>
      </div>
    </div>
  );
}
