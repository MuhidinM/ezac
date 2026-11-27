"use client";

import { useState } from "react";
import { LocateFixed } from "lucide-react";

import { DocumentUploader, DocumentsList } from "@/components/assessment/documents-panel";
import {
  ChipGroup,
  FieldSection,
  NumberField,
  TextAreaField,
  YesNoField,
} from "@/components/assessment/fields";
import type { StepProps } from "@/components/assessment/step-props";
import { FormField } from "@/components/dashboard/form-field";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { Button } from "@/components/ui/button";
import type { AssessmentDocument } from "@/lib/api/backoffice-types";
import { roundCoordinate } from "@/lib/backoffice/gps";
import { formatDateTime } from "@/lib/beneficiary/format";
import { usePortalT } from "@/lib/i18n/portal-client";
import { CONSENT_NOTICE_VERSION } from "@/lib/registration/constants";

export function StepVerification({
  draft,
  patch,
  errors,
  assessment,
  documents,
  onDocumentUploaded,
  onDocumentDeleted,
}: StepProps & {
  documents: AssessmentDocument[];
  onDocumentUploaded: (document: AssessmentDocument) => void;
  onDocumentDeleted: (documentId: string) => void;
}) {
  const observation = draft.observation;
  const verification = draft.verification;
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const { t: all, format, options } = usePortalT();
  const t = all.verification;

  const recorded = assessment.verification?.consent;
  const recordedNote =
    recorded?.consentedAt && recorded.dataProcessingConsent != null
      ? format(recorded.recordedByName ? t.recordedBy : t.recorded, {
          answer: recorded.dataProcessingConsent ? t.agreed : t.notAgreed,
          name: recorded.recordedByName ?? "",
          date: formatDateTime(recorded.consentedAt),
        })
      : undefined;

  const photoCount = documents.filter((document) => document.documentType === "photo").length;

  function captureLocation() {
    setGpsError(null);
    if (!("geolocation" in navigator)) {
      setGpsError(t.noGeolocation);
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setIsLocating(false);
        patch("verification", {
          gpsRecorded: true,
          // No finer than the phone's GPS can tell (about 1 m): it's a home address.
          gpsLat: roundCoordinate(position.coords.latitude),
          gpsLng: roundCoordinate(position.coords.longitude),
        });
      },
      (positionError) => {
        setIsLocating(false);
        setGpsError(
          positionError.code === positionError.PERMISSION_DENIED ? t.locationDenied : t.locationFailed,
        );
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  return (
    <div className="space-y-6">
      <FieldSection letter="O" title={t.observationTitle} description={t.observationDescription}>
        <div className="grid gap-4 md:grid-cols-2">
          <TextAreaField
            id="obs-housing"
            label={t.housingCondition}
            value={observation.housingCondition}
            onChange={(value) => patch("observation", { housingCondition: value })}
            error={errors["observation.housingCondition"]}
          />
          <TextAreaField
            id="obs-cleanliness"
            label={t.cleanliness}
            value={observation.cleanliness}
            onChange={(value) => patch("observation", { cleanliness: value })}
            error={errors["observation.cleanliness"]}
          />
          <TextAreaField
            id="obs-assets"
            label={t.visibleAssets}
            value={observation.visibleAssets}
            onChange={(value) => patch("observation", { visibleAssets: value })}
            error={errors["observation.visibleAssets"]}
          />
          <TextAreaField
            id="obs-general"
            label={t.general}
            value={observation.general}
            onChange={(value) => patch("observation", { general: value })}
            error={errors["observation.general"]}
          />
        </div>
      </FieldSection>

      <FieldSection letter="P" title={t.title}>
        <div className="space-y-6">
          <ChipGroup
            id="docs-verified"
            label={t.documentsVerified}
            options={options.verifiedDocuments}
            value={verification.documentsVerified}
            onChange={(value) => patch("verification", { documentsVerified: value })}
            error={errors["verification.documentsVerified"]}
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <YesNoField
              id="home-visit"
              label={t.homeVisit}
              hint={t.homeVisitHint}
              value={verification.homeVisitDone}
              onChange={(value) => patch("verification", { homeVisitDone: value })}
              error={errors["verification.homeVisitDone"]}
              required
            />
            <YesNoField
              id="community"
              label={t.community}
              value={verification.communityVerificationDone}
              onChange={(value) => patch("verification", { communityVerificationDone: value })}
              error={errors["verification.communityVerificationDone"]}
              required
            />
            <YesNoField
              id="emergency"
              label={t.emergency}
              value={verification.emergencyProcedure}
              onChange={(value) =>
                patch("verification", {
                  emergencyProcedure: value,
                  emergencyReason: value ? verification.emergencyReason : null,
                })
              }
              error={errors["verification.emergencyProcedure"]}
            />
          </div>
          {verification.emergencyProcedure ? (
            <TextAreaField
              id="emergency-reason"
              label={t.emergencyReason}
              value={verification.emergencyReason}
              onChange={(value) => patch("verification", { emergencyReason: value })}
              error={errors["verification.emergencyReason"]}
              required
            />
          ) : null}

          <div className="space-y-3 rounded-lg border border-black/[0.06] p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <YesNoField
                id="gps"
                label={t.gps}
                value={verification.gpsRecorded}
                onChange={(value) =>
                  patch("verification", {
                    gpsRecorded: value,
                    ...(value ? {} : { gpsLat: null, gpsLng: null }),
                  })
                }
                error={errors["verification.gpsRecorded"]}
                required
              />
              <Button type="button" variant="outline" onClick={captureLocation} disabled={isLocating}>
                <LocateFixed />
                {isLocating ? t.locating : t.useLocation}
              </Button>
            </div>
            {gpsError ? <InlineAlert tone="warning">{gpsError}</InlineAlert> : null}
            {verification.gpsRecorded ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <NumberField
                  id="gps-lat"
                  label={t.latitude}
                  min={-90}
                  max={90}
                  step={0.00001}
                  value={verification.gpsLat}
                  onChange={(value) => patch("verification", { gpsLat: value })}
                  error={errors["verification.gpsLat"]}
                  required
                />
                <NumberField
                  id="gps-lng"
                  label={t.longitude}
                  min={-180}
                  max={180}
                  step={0.00001}
                  value={verification.gpsLng}
                  onChange={(value) => patch("verification", { gpsLng: value })}
                  error={errors["verification.gpsLng"]}
                  required
                />
              </div>
            ) : null}
          </div>

          <div className="space-y-3 rounded-lg border border-black/[0.06] p-4">
            <div className="grid gap-5 sm:grid-cols-2">
              <YesNoField
                id="photos"
                label={t.photos}
                value={verification.photosTaken}
                onChange={(value) =>
                  patch("verification", {
                    photosTaken: value,
                    photoConsent: value ? verification.photoConsent : null,
                  })
                }
                error={errors["verification.photosTaken"]}
                required
              />
              {verification.photosTaken ? (
                <YesNoField
                  id="photo-consent"
                  label={t.photoConsent}
                  value={verification.photoConsent}
                  onChange={(value) => patch("verification", { photoConsent: value })}
                  error={errors["verification.photoConsent"]}
                  required
                />
              ) : null}
            </div>
            {verification.photosTaken && photoCount === 0 ? (
              <InlineAlert tone="warning">{t.uploadPhoto}</InlineAlert>
            ) : null}
          </div>
        </div>
      </FieldSection>

      <FieldSection title={t.consentTitle} description={t.consentDescription}>
        <div className="space-y-3">
          <p className="text-sm text-black/70">{t.consentNotice}</p>
          <FormField
            label={t.consentLabel}
            htmlFor="assessment-consent"
            hint={recordedNote}
            error={errors["verification.consent"]}
          >
            {(control) => (
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-black/10 px-4 py-3">
                <input
                  {...control}
                  type="checkbox"
                  checked={verification.consent?.dataProcessingConsent === true}
                  onChange={(event) =>
                    patch("verification", {
                      consent: { dataProcessingConsent: event.target.checked, noticeVersion: CONSENT_NOTICE_VERSION },
                    })
                  }
                  className="mt-0.5 size-4 accent-brand"
                />
                <span className="text-sm text-navy">{t.consentCheckbox}</span>
              </label>
            )}
          </FormField>
        </div>
      </FieldSection>

      <FieldSection
        title={t.documentsTitle}
        description={t.documentsDescription}
      >
        <div className="space-y-4">
          <DocumentsList assessmentId={assessment.id} documents={documents} onDeleted={onDocumentDeleted} />
          <DocumentUploader assessmentId={assessment.id} documents={documents} onUploaded={onDocumentUploaded} />
        </div>
      </FieldSection>
    </div>
  );
}
