"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Copy, History, Save } from "lucide-react";

import { ApplicantCard, applicantDetails } from "@/components/assessment/applicant-card";
import { StepNav, type StepState } from "@/components/assessment/step-nav";
import type { StepProps } from "@/components/assessment/step-props";
import { StepFinance } from "@/components/assessment/steps/step-finance";
import { StepHousehold } from "@/components/assessment/steps/step-household";
import { StepHousing } from "@/components/assessment/steps/step-housing";
import { StepInfo } from "@/components/assessment/steps/step-info";
import { StepEmpowerment } from "@/components/assessment/steps/step-empowerment";
import { StepSubmit, clearSubmitInputs } from "@/components/assessment/steps/step-submit";
import { StepVerification } from "@/components/assessment/steps/step-verification";
import { StepVulnerability } from "@/components/assessment/steps/step-vulnerability";
import { StepWellbeing } from "@/components/assessment/steps/step-wellbeing";
import { useLeaveGuard } from "@/lib/hooks/use-leave-guard";
import { AssessmentStatusBadge } from "@/components/backoffice/status-badges";
import { BasicDetailsDialog, bankLockFor } from "@/components/beneficiary/basic-details-dialog";
import { ErrorAlert } from "@/components/dashboard/error-alert";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { PageHeader } from "@/components/dashboard/page-header";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { requestPath } from "@/components/whitelist/whitelist-form-dialog";
import type {
  Assessment,
  AssessmentDocument,
  AssessmentListItem,
  AssessmentValidation,
  BeneficiaryWhitelist,
  EconomicEmpowerment,
  SectionKey,
} from "@/lib/api/backoffice-types";
import { apiClient } from "@/lib/api/client";
import {
  ApiError,
  VERSION_CONFLICT_MESSAGE,
  fieldErrorMap,
  isSessionEnded,
  isVersionConflict,
} from "@/lib/api/errors";
import { usePortalT } from "@/lib/i18n/portal-client";
import type { BeneficiaryDetail, PaginatedItems } from "@/lib/api/types";
import { useResource } from "@/lib/api/use-resource";
import { useSession } from "@/lib/auth/use-session";
import {
  clearDraftBackup,
  createAutosave,
  createSaveQueue,
  hasNewWork,
  notSavedErrors,
  notSavedItems,
  readDraftBackup,
  shouldOfferRestore,
  writeDraftBackup,
  type DraftBackup,
  type NotSavedItem,
} from "@/lib/backoffice/autosave";
import { normaliseEconomicEmpowerment } from "@/lib/backoffice/economic-empowerment";
import { formatDate } from "@/lib/backoffice/format";
import { leaveNotice } from "@/lib/backoffice/notice";
import {
  assessmentBeneficiaryId,
  draftFromAssessment,
  eeReadinessOf,
  fieldLabel,
  REVIEW_STEP,
  firstIncompleteStep,
  isEditable,
  isStepComplete,
  issueText,
  mergeDraft,
  notRequiredSections,
  reviewInfo,
  sectionsBody,
  stepForField,
  stepsIn,
  type AssessmentDetail,
  type AssessmentDraft,
  type StepId,
} from "@/lib/backoffice/assessment-steps";
import { copyToClipboard } from "@/lib/clipboard";

/** Sent by the idle sign-out (components/auth/idle-sign-out.tsx). */
const IDLE_WARNING_EVENT = "ezac:idle-warning";
const BEFORE_SIGN_OUT_EVENT = "ezac:before-sign-out";

function apiPath(id: string) {
  return `/bff/backoffice/assessments/${encodeURIComponent(id)}`;
}

type SaveOptions = { keepalive?: boolean; signal?: AbortSignal };
/** saved: nothing left to save; partial: the server refused some sections; failed: nothing saved. */
type SaveOutcome = "saved" | "partial" | "failed";
/** Unsaved sections, each with the number of its last change. */
type Changes = Partial<Record<SectionKey, number>>;

function sectionsOf(changes: Changes) {
  return Object.keys(changes) as SectionKey[];
}

function timeOfDay(date: Date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function AssessmentWizard({ initial }: { initial: AssessmentDetail }) {
  const router = useRouter();
  const { t: all, locale, format, errorText, fieldErrorText } = usePortalT();
  const t = all.wizard;
  const STEPS = useMemo(() => stepsIn(all), [all]);
  const path = apiPath(initial.id);
  const beneficiaryId = assessmentBeneficiaryId(initial);
  // Sex and location for the basic details card; the assessment's applicant lacks them.
  const { data: beneficiary, mutate: setBeneficiary } = useResource<BeneficiaryDetail>(
    beneficiaryId ? `/bff/beneficiaries/${encodeURIComponent(beneficiaryId)}` : null,
  );
  // The household's other assessments: an approved one settles the bank account.
  const { session } = useSession();
  const { data: history } = useResource<AssessmentListItem[] | PaginatedItems<AssessmentListItem>>(
    beneficiaryId ? `/bff/backoffice/beneficiaries/${encodeURIComponent(beneficiaryId)}/assessments` : null,
  );
  // A fast-track whitelist entry can pool the household without an assessment.
  const { data: whitelist, error: whitelistError } = useResource<BeneficiaryWhitelist>(
    beneficiaryId ? requestPath(beneficiaryId) : null,
  );
  const bankLock = bankLockFor({
    isAdmin: session?.isAdmin ?? false,
    assessments: Array.isArray(history) ? history : history?.items,
    poolStatus: beneficiary?.poolStatus ?? initial.pool?.status,
    whitelist: whitelistError ? undefined : whitelist,
  });

  const [assessment, setAssessment] = useState<AssessmentDetail>(initial);
  const [draft, setDraft] = useState<AssessmentDraft>(() => draftFromAssessment(initial));
  // The latest answers, version and unsaved sections, read by saves that
  // start after a queue wait, before React has rendered the newest state.
  const draftRef = useRef(draft);
  const versionRef = useRef(initial.version ?? null);
  const changeCount = useRef(0);
  const pendingRef = useRef<Changes>({});
  // Sections the server refused (data.notSaved), at the change it refused.
  const refusedRef = useRef<Changes>({});
  // Autosave stops while either is set: a conflict waits for the officer's
  // choice, an ended session for signing in again.
  const conflictRef = useRef(false);
  const sessionEndedRef = useRef(false);
  const [dirtySections, setDirtySections] = useState<SectionKey[]>([]);
  const isDirty = dirtySections.length > 0;
  const [notSaved, setNotSaved] = useState<NotSavedItem[]>([]);
  // A copy of unsaved answers kept in this browser that is newer than the server's.
  const [restore, setRestore] = useState<DraftBackup | null>(null);
  const [documents, setDocuments] = useState<AssessmentDocument[]>(initial.documents ?? []);
  // A returned assessment opens on review; a draft moves to its first
  // incomplete step once the first validation lands.
  const [step, setStep] = useState<StepId>(initial.status === "RETURNED" ? REVIEW_STEP : 1);
  const userPickedStep = useRef(initial.status === "RETURNED");
  // Set once the session is ending, so the unsaved-changes prompt doesn't hold up the sign-out.
  const signingOut = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  // Saving before a step change; autosaves don't hold up the step buttons.
  const [isMoving, setIsMoving] = useState(false);
  // The last failed save, shown with Retry (and "Sign in again" when the session ended).
  const [saveError, setSaveError] = useState<unknown>(null);
  // Set when someone else changed the assessment (409): the officer's answers
  // stay on screen to copy, and nothing navigates away on its own.
  const [conflict, setConflict] = useState<string | null>(null);
  const [conflictCopied, setConflictCopied] = useState<boolean | null>(null);
  const [isReloading, setIsReloading] = useState(false);
  const [reloadError, setReloadError] = useState<unknown>(null);
  // An in-app link clicked while the step has unsaved changes.
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  // Moves focus to the new step's heading after the officer changes step.
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const focusStepHeading = useRef(false);
  const [saveFieldErrors, setSaveFieldErrors] = useState<Record<string, string>>({});
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [validation, setValidation] = useState<AssessmentValidation | null>(null);
  // True until the first validation lands; later refreshes keep the old result on screen.
  const [isValidating, setIsValidating] = useState(true);
  const [showValidation, setShowValidation] = useState(initial.status === "RETURNED");
  const [basicOpen, setBasicOpen] = useState(false);

  const validate = useCallback(async () => {
    try {
      setValidation(await apiClient<AssessmentValidation>(`${path}/validation`));
    } catch {
      // Progress stays as last known; the submit step explains failures.
    } finally {
      setIsValidating(false);
    }
  }, [path]);

  useEffect(() => {
    let cancelled = false;
    apiClient<AssessmentValidation>(`${path}/validation`)
      .then((result) => {
        if (cancelled) return;
        setValidation(result);
        // Resume a draft where the work stops, unless the officer already moved.
        if (!userPickedStep.current) {
          userPickedStep.current = true;
          const resume = firstIncompleteStep(result.sectionsComplete ?? {}, notRequiredSections(draftRef.current.household));
          if (resume === REVIEW_STEP) setShowValidation(true);
          setStep(resume);
        }
      })
      .catch(() => {
        if (!cancelled) userPickedStep.current = true;
      })
      .finally(() => {
        if (!cancelled) setIsValidating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);

  // Unsaved answers would be lost on tab close.
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!signingOut.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  /** Show the unsaved sections, and keep a copy of them in this browser (or drop it when none are left). */
  const syncPending = useCallback(() => {
    const sections = sectionsOf(pendingRef.current);
    setDirtySections(sections);
    if (sections.length === 0) clearDraftBackup(initial.id);
    else writeDraftBackup(initial.id, Object.fromEntries(sections.map((section) => [section, draftRef.current[section]])));
  }, [initial.id]);

  /** Forget every unsaved change (after loading the latest version, or leaving without saving). */
  const dropPending = useCallback(() => {
    pendingRef.current = {};
    refusedRef.current = {};
    setNotSaved([]);
    syncPending();
  }, [syncPending]);

  const autosave = useRef<ReturnType<typeof createAutosave> | null>(null);

  const patch: StepProps["patch"] = useCallback(
    (section, value) => {
      draftRef.current = { ...draftRef.current, [section]: { ...draftRef.current[section], ...value } };
      setDraft(draftRef.current);
      pendingRef.current = { ...pendingRef.current, [section]: ++changeCount.current };
      syncPending();
      autosave.current?.changed();
    },
    [syncPending],
  );

  /**
   * Save every unsaved section with PATCH ?partial=true: the server keeps the
   * good sections and lists the others in `notSaved`, which stay unsaved with
   * their messages on the fields. `keepalive` lets the request finish while
   * the page signs out; `signal` lets the sign-out cancel it. Runs through the
   * queue below, never twice at once.
   */
  async function saveNow(options?: SaveOptions): Promise<SaveOutcome> {
    const sent = { ...pendingRef.current };
    const sections = sectionsOf(sent);
    if (sections.length === 0) return "saved";
    // Waits for the officer's choice; the conflict alert is already on screen.
    if (conflictRef.current) return "failed";
    setIsSaving(true);
    setSaveError(null);
    try {
      const response = await apiClient<(AssessmentDetail & { notSaved?: unknown }) | null>(`${path}?partial=true`, {
        method: "PATCH",
        body: JSON.stringify(sectionsBody(sections, draftRef.current, versionRef.current)),
        keepalive: options?.keepalive,
        signal: options?.signal,
      });
      if (!response) throw new Error(t.noAnswer);
      const { notSaved: notSavedRaw, ...updated } = response;
      const refused = notSavedItems(notSavedRaw);
      const refusedSections = new Set(refused.map((item) => item.section));
      // Still unsaved: sections the server refused, and sections changed while this save ran.
      const left: Changes = {};
      const nowRefused: Changes = {};
      for (const [section, change] of Object.entries(pendingRef.current) as [SectionKey, number][]) {
        if (refusedSections.has(section) && sent[section] === change) nowRefused[section] = change;
        if (refusedSections.has(section) || sent[section] !== change) left[section] = change;
      }
      pendingRef.current = left;
      refusedRef.current = nowRefused;
      versionRef.current = updated.version ?? versionRef.current;
      setAssessment(updated);
      // The server's copy of each saved section; what is still unsaved stays as typed.
      draftRef.current = mergeDraft(draftFromAssessment(updated), draftRef.current, sectionsOf(left));
      setDraft(draftRef.current);
      if (updated.documents) setDocuments(updated.documents);
      setNotSaved(refused);
      setSaveFieldErrors(notSavedErrors(refused.map((item) => ({ ...item, message: fieldErrorText({ ...item, code: item.code ?? undefined }) }))));
      syncPending();
      setSavedAt(new Date());
      void validate();
      return refused.length > 0 ? "partial" : "saved";
    } catch (error) {
      // Cancelled by the sign-out: the page is leaving, and the save may still land.
      if (error instanceof DOMException && error.name === "AbortError") return "failed";
      if (error instanceof ApiError && error.status === 409) {
        // Keep the officer here with their answers: they choose to copy them
        // and load the latest version, instead of losing them after a timer.
        conflictRef.current = true;
        setConflict(errorText(error, isVersionConflict(error) ? VERSION_CONFLICT_MESSAGE : error.message));
        setConflictCopied(null);
        return "failed";
      }
      // The answers stay on screen and in this browser; "Sign in again" retries.
      if (isSessionEnded(error)) sessionEndedRef.current = true;
      setSaveError(error);
      if (error instanceof ApiError && error.errors.length > 0) setSaveFieldErrors(fieldErrorMap(error.errors, fieldErrorText));
      return "failed";
    } finally {
      setIsSaving(false);
    }
  }

  // Saves queue up and run one at a time, each with the latest saveNow.
  const saveLatest = useRef(saveNow);
  useEffect(() => {
    saveLatest.current = saveNow;
  });
  const queue = useRef<ReturnType<typeof createSaveQueue<SaveOptions, SaveOutcome>> | null>(null);
  const save = useCallback((options?: SaveOptions) => {
    queue.current ??= createSaveQueue<SaveOptions, SaveOutcome>((next) => saveLatest.current(next));
    return queue.current.run(options);
  }, []);

  /** Retry by hand, or after signing in again. */
  const retrySave = useCallback(() => {
    sessionEndedRef.current = false;
    return save();
  }, [save]);

  // Autosave: 3 s after the last change, and every minute while answers are unsaved.
  useEffect(() => {
    const timer = createAutosave({
      save: () => save(),
      shouldSave: () =>
        hasNewWork(pendingRef.current, refusedRef.current) &&
        !conflictRef.current &&
        !sessionEndedRef.current &&
        !signingOut.current,
    });
    autosave.current = timer;
    return () => {
      timer.dispose();
      autosave.current = null;
    };
  }, [save]);

  // A copy of unsaved answers from an earlier visit: offer it when it is newer than the server's.
  useEffect(() => {
    const backup = readDraftBackup(initial.id);
    // The copy lives in localStorage, readable only after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (shouldOfferRestore(backup, initial.updatedAt)) setRestore(backup);
    else if (backup) clearDraftBackup(initial.id);
  }, [initial.id, initial.updatedAt]);

  function restoreAnswers() {
    if (!restore) return;
    const next: Record<string, unknown> = { ...draftRef.current };
    const pending: Changes = { ...pendingRef.current };
    for (const [section, value] of Object.entries(restore.sections)) {
      if (!(section in next) || !value || typeof value !== "object") continue;
      next[section] = { ...(next[section] as object), ...(value as object) };
      // A copy from before 7.1 may hold our old upper-case option values.
      if (section === "economicEmpowerment") {
        next[section] = normaliseEconomicEmpowerment(next[section] as EconomicEmpowerment);
      }
      pending[section as SectionKey] = ++changeCount.current;
    }
    draftRef.current = next as AssessmentDraft;
    setDraft(draftRef.current);
    pendingRef.current = pending;
    syncPending();
    setRestore(null);
    autosave.current?.changed();
  }

  function discardRestore() {
    setRestore(null);
    // Keep the copy of anything typed since the page opened.
    if (sectionsOf(pendingRef.current).length === 0) clearDraftBackup(initial.id);
  }

  // Idle sign-out: save the unsaved answers when the one-minute warning opens,
  // and again just before signing out, so they aren't lost.
  useEffect(() => {
    function saveInBackground(signal?: AbortSignal) {
      return save({ keepalive: true, signal });
    }
    function onIdleWarning() {
      void saveInBackground();
    }
    function onBeforeSignOut(event: Event) {
      signingOut.current = true;
      // Unsubmitted review inputs stay out of the next person's session on a shared PC.
      clearSubmitInputs(initial.id);
      const detail = (
        event as CustomEvent<{ waitUntil?: (work: Promise<unknown>) => void; signal?: AbortSignal } | null>
      ).detail;
      // The sign-out aborts the save through `signal` if it is still running when the wait ends.
      detail?.waitUntil?.(saveInBackground(detail?.signal));
    }
    window.addEventListener(IDLE_WARNING_EVENT, onIdleWarning);
    window.addEventListener(BEFORE_SIGN_OUT_EVENT, onBeforeSignOut);
    return () => {
      window.removeEventListener(IDLE_WARNING_EVENT, onIdleWarning);
      window.removeEventListener(BEFORE_SIGN_OUT_EVENT, onBeforeSignOut);
    };
  }, [initial.id, save]);

  async function goTo(next: StepId) {
    if (next === step) return;
    userPickedStep.current = true;
    autosave.current?.cancel();
    setIsMoving(true);
    const outcome = await save();
    setIsMoving(false);
    if (outcome === "failed") return;
    // Stay while this step has answers the server refused: their messages are on its fields.
    const here = STEPS.find((item) => item.id === step)?.sections ?? [];
    if (outcome === "partial" && here.some((section) => section in refusedRef.current)) return;
    if (next === REVIEW_STEP) {
      setShowValidation(true);
      void validate();
    }
    focusStepHeading.current = true;
    setStep(next);
    document.getElementById("assessment-top")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // After a step change, put focus (and the screen reader) on the new step's
  // heading instead of leaving it on the button at the bottom of the old one.
  useEffect(() => {
    if (!focusStepHeading.current) return;
    focusStepHeading.current = false;
    stepHeading.current?.focus({ preventScroll: true });
  }, [step]);

  // Sidebar, breadcrumb and other links ask first while the step has unsaved answers.
  useLeaveGuard(isDirty, setLeaveTo);

  async function leave(saveFirst: boolean) {
    const target = leaveTo;
    if (!target) return;
    if (saveFirst) {
      setIsLeaving(true);
      const outcome = await save();
      setIsLeaving(false);
      // The error, the conflict or the refused answers show on the page; stay.
      if (outcome !== "saved") {
        setLeaveTo(null);
        return;
      }
    } else {
      dropPending();
    }
    setLeaveTo(null);
    router.push(target);
  }

  async function copyConflictAnswers() {
    const definition = STEPS.find((item) => item.id === step);
    const unsaved = sectionsOf(pendingRef.current);
    const body = sectionsBody(unsaved.length > 0 ? unsaved : (definition?.sections ?? []), draftRef.current);
    const text = `${name} — step ${step}${definition ? `: ${definition.title}` : ""}\n${JSON.stringify(body, null, 2)}`;
    setConflictCopied(await copyToClipboard(text));
  }

  async function refreshApplicant() {
    try {
      const fresh = await apiClient<AssessmentDetail>(path);
      setAssessment((prev) => ({ ...prev, applicant: fresh.applicant }));
    } catch {
      // Keep the old card; the next save refreshes it anyway.
    }
    void validate();
  }

  /** After a 409: drop the step's unsaved answers and show what is saved now. */
  async function loadLatest() {
    setIsReloading(true);
    setReloadError(null);
    try {
      const fresh = await apiClient<AssessmentDetail>(path);
      if (!isEditable(fresh.status)) {
        // It was submitted or closed meanwhile: the detail page says what happened.
        dropPending();
        router.push(`/dashboard/assessments/${initial.id}`);
        return;
      }
      setAssessment(fresh);
      versionRef.current = fresh.version ?? null;
      draftRef.current = draftFromAssessment(fresh);
      setDraft(draftRef.current);
      setDocuments(fresh.documents ?? []);
      dropPending();
      conflictRef.current = false;
      setConflict(null);
      setSaveFieldErrors({});
      void validate();
    } catch (error) {
      setReloadError(error);
    } finally {
      setIsReloading(false);
    }
  }

  /**
   * Take the documents and version the server has now, after this officer
   * uploaded or deleted a document, so the next save isn't refused as stale.
   */
  async function refreshDocuments() {
    void validate();
    try {
      const fresh = await apiClient<AssessmentDetail>(path);
      versionRef.current = fresh.version ?? versionRef.current;
      setAssessment((prev) => ({ ...prev, version: fresh.version, documents: fresh.documents }));
      setDocuments(fresh.documents ?? []);
    } catch {
      // The list already shows the change; the next save reports any conflict.
    }
  }

  const validationErrors = useMemo(() => {
    if (!showValidation || !validation) return {};
    return Object.fromEntries(
      (validation.errors ?? []).map((issue) => [issue.field, issueText(fieldErrorText(issue), all.validation.required)]),
    );
  }, [showValidation, validation, fieldErrorText, all]);

  const errors = { ...validationErrors, ...saveFieldErrors };

  const workingAgeCount = draft.household.workingAgeCount;
  const stepStates = useMemo(() => {
    const complete = validation?.sectionsComplete ?? {};
    const notRequired = notRequiredSections({ workingAgeCount });
    const issueSteps = new Set(
      showValidation ? (validation?.errors ?? []).map((issue) => stepForField(issue.field)) : [],
    );
    const states = {} as Record<StepId, StepState>;
    for (const definition of STEPS) {
      if (definition.id === REVIEW_STEP) {
        states[REVIEW_STEP] = validation?.valid ? "complete" : "todo";
        continue;
      }
      const done = isStepComplete(definition, complete, notRequired);
      states[definition.id] = issueSteps.has(definition.id) ? "issues" : done ? "complete" : "todo";
    }
    return states;
  }, [validation, showValidation, workingAgeCount, STEPS]);

  const basicMissing = (validation?.errors ?? []).filter((issue) => stepForField(issue.field) === 0);
  const definition = STEPS.find((item) => item.id === step)!;
  const stepProps: StepProps = {
    draft,
    patch,
    errors,
    assessment,
    totals: validation?.totals ?? assessment.totals,
  };
  const name = assessment.applicant?.fullName ?? t.beneficiary;
  const applicant = applicantDetails(assessment, beneficiary);
  const review = reviewInfo(assessment);
  // A draft waits for its first validation, which picks the step to resume on.
  const resuming = isValidating && initial.status !== "RETURNED";

  return (
    <section className="space-y-6" id="assessment-top">
      <PageHeader
        back={
          beneficiaryId
            ? { href: `/dashboard/beneficiary/${beneficiaryId}`, label: name }
            : { href: "/dashboard/assessments", label: t.backToList }
        }
        title={t.title}
        meta={<AssessmentStatusBadge status={assessment.status} />}
        description={
          assessment.status === "RETURNED"
            ? review.byHeadOffice
              ? t.returnedByHeadOffice
              : t.returnedBySupervisor
            : t.autosaves
        }
        actions={
          <div className="flex flex-wrap items-center justify-end gap-3">
            <SaveStatus
              saving={isSaving}
              failed={saveError !== null || conflict !== null || notSaved.length > 0}
              dirty={isDirty}
              savedAt={savedAt}
              onRetry={conflict ? undefined : () => void retrySave()}
            />
            {step !== REVIEW_STEP ? (
              <Button variant="outline" onClick={() => void retrySave()} disabled={!isDirty || isSaving}>
                <Save />
                {t.saveNow}
              </Button>
            ) : null}
          </div>
        }
      />

      {restore ? (
        <InlineAlert
          tone="info"
          title={t.restoreTitle}
          action={
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" onClick={discardRestore}>
                {t.discard}
              </Button>
              <Button type="button" size="sm" onClick={restoreAnswers}>
                <History />
                {t.restore}
              </Button>
            </div>
          }
        >
          {format(t.restoreBody, {
            date: formatDate(new Date(restore.savedAt).toISOString()),
            time: timeOfDay(new Date(restore.savedAt)),
          })}
        </InlineAlert>
      ) : null}

      {assessment.status === "RETURNED" && review.comment ? (
        <InlineAlert tone="warning" title={review.byHeadOffice ? t.headOfficeComment : t.supervisorComment}>
          {review.comment}
        </InlineAlert>
      ) : null}

      <ApplicantCard
        applicant={applicant}
        onEdit={beneficiaryId ? () => setBasicOpen(true) : undefined}
        missingCount={showValidation ? basicMissing.length : 0}
        readiness={eeReadinessOf(assessment)}
      />

      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-4 lg:self-start">
          <StepNav current={step} states={stepStates} onSelect={(next) => void goTo(next)} disabled={isMoving} />
        </aside>

        <div className="min-w-0 space-y-5">
          <div>
            <p className="text-xs font-medium text-brand">
              {definition.letters
                ? format(t.stepOfSection, { step, total: REVIEW_STEP, letters: definition.letters })
                : format(t.stepOf, { step, total: REVIEW_STEP })}
            </p>
            <h2
              ref={stepHeading}
              tabIndex={-1}
              aria-describedby="assessment-step-position"
              className="mt-0.5 text-lg font-semibold tracking-tight text-navy outline-none"
            >
              {definition.title}
            </h2>
            <p className="text-sm text-black/60">{definition.description}</p>
            <span id="assessment-step-position" className="sr-only">
              {format(t.stepOf, { step, total: REVIEW_STEP })}
            </span>
          </div>

          {conflict ? (
            <InlineAlert
              tone="warning"
              title={t.conflictTitle}
              action={
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void copyConflictAnswers()}>
                    {conflictCopied ? <Check /> : <Copy />}
                    {conflictCopied ? t.copied : t.copyAnswers}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void loadLatest()}
                    loading={isReloading}
                    loadingText={t.loadingLatest}
                  >
                    {t.loadLatest}
                  </Button>
                </div>
              }
            >
              {conflict.replace(/([A-Za-z0-9])$/, "$1.")} {t.conflictBody}
              {conflictCopied === false ? ` ${t.copyFailed}` : ""}
            </InlineAlert>
          ) : null}
          <ErrorAlert error={saveError} onRetry={() => void retrySave()} fallback={t.saveFailed} />
          {notSaved.length > 0 ? (
            <InlineAlert tone="warning" title={t.notSavedTitle}>
              <ul className="space-y-1">
                {notSaved.map((item) => {
                  const owner = stepForField(item.field);
                  return (
                    <li key={`${item.field}:${item.message}`}>
                      {fieldLabel(item.field, all)}:{" "}
                      {issueText(fieldErrorText({ ...item, code: item.code ?? undefined }), all.validation.required)}
                      {owner !== 0 && owner !== step ? (
                        <>
                          {" "}
                          <button
                            type="button"
                            className="font-medium text-brand underline-offset-2 hover:underline"
                            onClick={() => void goTo(owner)}
                          >
                            {format(t.goToStep, { step: owner })}
                          </button>
                        </>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </InlineAlert>
          ) : null}
          <ErrorAlert error={reloadError} onRetry={() => void loadLatest()} fallback={t.reloadFailed} />

          {resuming ? <div className="h-64 animate-pulse rounded-xl bg-black/[0.04]" role="status" aria-label={t.loading} /> : null}
          {!resuming && step === 1 ? <StepInfo {...stepProps} /> : null}
          {!resuming && step === 2 ? <StepHousehold {...stepProps} /> : null}
          {!resuming && step === 3 ? <StepFinance {...stepProps} /> : null}
          {!resuming && step === 4 ? <StepHousing {...stepProps} /> : null}
          {!resuming && step === 5 ? <StepWellbeing {...stepProps} /> : null}
          {!resuming && step === 6 ? <StepVulnerability {...stepProps} /> : null}
          {!resuming && step === 7 ? (
            <StepVerification
              {...stepProps}
              documents={documents}
              onDocumentUploaded={(document) => {
                setDocuments((prev) => [...prev, document]);
                void refreshDocuments();
              }}
              onDocumentDeleted={(documentId) => {
                setDocuments((prev) => prev.filter((item) => item.id !== documentId));
                void refreshDocuments();
              }}
            />
          ) : null}
          {!resuming && step === 8 ? <StepEmpowerment {...stepProps} /> : null}
          {!resuming && step === REVIEW_STEP ? (
            <StepSubmit
              assessment={assessment}
              validation={validation}
              isValidating={isValidating}
              onGoToStep={(next) => void goTo(next)}
              onEditBasicDetails={() => setBasicOpen(true)}
              onRetryValidation={validate}
              onSubmitted={(submitted) => {
                leaveNotice(`assessment:${submitted.id}`, t.submitted);
                router.push(`/dashboard/assessments/${submitted.id}`);
              }}
            />
          ) : null}

          {step !== REVIEW_STEP ? (
            <div className="flex items-center justify-between gap-3 border-t border-black/[0.06] pt-5">
              <Button
                variant="outline"
                onClick={() => void goTo((step - 1) as StepId)}
                disabled={step === 1 || isMoving}
              >
                <ArrowLeft className="rtl:rotate-180" />
                {t.back}
              </Button>
              <Button onClick={() => void goTo((step + 1) as StepId)} disabled={isMoving}>
                {isMoving ? t.saving : step === REVIEW_STEP - 1 ? t.reviewSubmit : t.saveContinue}
                <ArrowRight className="rtl:rotate-180" />
              </Button>
            </div>
          ) : (
            <div className="border-t border-black/[0.06] pt-5">
              <Button variant="outline" onClick={() => void goTo((REVIEW_STEP - 1) as StepId)}>
                <ArrowLeft className="rtl:rotate-180" />
                {format(t.backTo, { step: STEPS[REVIEW_STEP - 2].title.toLocaleLowerCase(locale) })}
              </Button>
            </div>
          )}
        </div>
      </div>

      <Dialog open={leaveTo !== null} onOpenChange={(open) => (open || isLeaving ? null : setLeaveTo(null))}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-navy">{t.leaveTitle}</DialogTitle>
            <DialogDescription>{t.leaveBody}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setLeaveTo(null)} disabled={isLeaving}>
              {t.stay}
            </Button>
            <Button type="button" variant="destructive-outline" onClick={() => void leave(false)} disabled={isLeaving}>
              {t.leaveWithoutSaving}
            </Button>
            <Button type="button" onClick={() => void leave(true)} loading={isLeaving} loadingText={t.saving}>
              <Save />
              {t.saveAndLeave}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {beneficiaryId ? (
        <BasicDetailsDialog
          beneficiaryId={beneficiaryId}
          initial={{
            ...applicant,
            // The household's own version, so an edit made elsewhere meanwhile is caught (409).
            version: (beneficiary as { version?: number | null } | undefined)?.version ?? null,
            pendingBankChange: (beneficiary as { pendingBankChange?: boolean } | undefined)?.pendingBankChange,
          }}
          onReload={() => void refreshApplicant()}
          open={basicOpen}
          onOpenChange={setBasicOpen}
          onSaved={(updated) => {
            if (beneficiary && updated) setBeneficiary({ ...beneficiary, ...updated });
            void refreshApplicant();
          }}
          externalErrors={validationErrors}
          bankLock={bankLock}
        />
      ) : null}
    </section>
  );
}

/** "Saving…", "Saved at 10:42" or "Not saved – Retry" in the page header. */
function SaveStatus({
  saving,
  failed,
  dirty,
  savedAt,
  onRetry,
}: {
  saving: boolean;
  failed: boolean;
  dirty: boolean;
  savedAt: Date | null;
  onRetry?: () => void;
}) {
  const { t: all, format } = usePortalT();
  const t = all.wizard;
  let content: ReactNode = null;
  if (saving) content = t.saving;
  else if (failed) {
    content = (
      <span className="font-medium text-rose-700">
        {t.notSaved}
        {onRetry ? (
          <>
            {" – "}
            <button type="button" className="underline underline-offset-2 hover:no-underline" onClick={onRetry}>
              {t.retry}
            </button>
          </>
        ) : null}
      </span>
    );
  } else if (dirty) content = t.unsavedChanges;
  else if (savedAt) content = format(t.savedAt, { time: timeOfDay(savedAt) });
  return (
    <p role="status" aria-live="polite" className="text-sm text-black/60">
      {content}
    </p>
  );
}

export function AssessmentLocked({ assessment }: { assessment: Pick<Assessment, "id"> }) {
  const { t } = usePortalT();
  return (
    <InlineAlert
      tone="info"
      title={t.wizard.lockedTitle}
      action={
        <Button variant="outline" size="sm" asChild>
          <Link href={`/dashboard/assessments/${assessment.id}`}>{t.wizard.viewAssessment}</Link>
        </Button>
      }
    >
      {t.wizard.lockedBody}
    </InlineAlert>
  );
}
