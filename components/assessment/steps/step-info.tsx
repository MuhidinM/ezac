"use client";

import { ChipGroup, FieldSection, TextField } from "@/components/assessment/fields";
import type { StepProps } from "@/components/assessment/step-props";
import { DetailList } from "@/components/dashboard/panel";
import { usePortalT } from "@/lib/i18n/portal-client";

export function StepInfo({ draft, patch, errors, assessment }: StepProps) {
  const info = assessment.assessmentInfo;
  const { t: all, options } = usePortalT();
  const t = all.info;

  return (
    <div className="space-y-6">
      <FieldSection letter="A" title={t.title}>
        <div className="space-y-5">
          <div className="max-w-xs">
            <TextField
              id="assessment-date"
              type="date"
              label={t.assessmentDate}
              hint={t.assessmentDateHint}
              value={draft.assessmentInfo.assessmentDate}
              onChange={(value) => patch("assessmentInfo", { assessmentDate: value })}
              error={errors["assessmentInfo.assessmentDate"]}
              required
            />
          </div>
          <DetailList
            columns={4}
            items={[
              { label: t.region, value: info?.region },
              { label: t.zone, value: info?.zone },
              { label: t.woreda, value: info?.woreda },
              { label: t.kebele, value: info?.kebele },
              { label: t.branch, value: info?.branchName },
              { label: t.officer, value: info?.officerName },
              { label: t.supervisor, value: info?.supervisorName },
            ]}
          />
        </div>
      </FieldSection>

      <FieldSection
        letter="C"
        title={t.asnafTitle}
        description={t.asnafDescription}
      >
        <div className="space-y-4">
          <ChipGroup
            id="asnaf"
            label={t.categories}
            options={options.asnaf}
            value={draft.asnaf.categories}
            onChange={(categories) =>
              patch("asnaf", {
                categories,
                otherText: categories.includes("other") ? draft.asnaf.otherText : null,
              })
            }
            error={errors["asnaf.categories"]}
            required
          />
          {draft.asnaf.categories.includes("other") ? (
            <div className="max-w-md">
              <TextField
                id="asnaf-other"
                label={t.otherCategory}
                value={draft.asnaf.otherText}
                onChange={(value) => patch("asnaf", { otherText: value })}
                error={errors["asnaf.otherText"]}
                required
              />
            </div>
          ) : null}
        </div>
      </FieldSection>
    </div>
  );
}
