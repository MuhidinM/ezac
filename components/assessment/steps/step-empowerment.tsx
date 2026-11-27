"use client";

import {
  ChipGroup,
  FieldSection,
  MoneyField,
  SelectField,
  TextAreaField,
  TextField,
  YesNoField,
} from "@/components/assessment/fields";
import type { StepProps } from "@/components/assessment/step-props";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { FormField } from "@/components/dashboard/form-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { EconomicEmpowerment } from "@/lib/api/backoffice-types";
import { economicEmpowermentAfter } from "@/lib/backoffice/assessment-steps";
import { usePortalT } from "@/lib/i18n/portal-client";

/** Section Q: twelve short questions on whether the household suits an economic empowerment programme. */
export function StepEmpowerment({ draft, patch, errors }: StepProps) {
  const ee = draft.economicEmpowerment;
  const { t: all, options } = usePortalT();
  const t = all.empowerment;
  const workingAge = draft.household.workingAgeCount;
  // Required at submit only when the household has a working-age member (RR 25.3).
  const required = (workingAge ?? 0) > 0;
  const error = (key: keyof EconomicEmpowerment) => errors[`economicEmpowerment.${key}`];

  function update(change: Partial<EconomicEmpowerment>) {
    // Replace the whole section, so answers to questions now hidden are cleared too.
    patch("economicEmpowerment", economicEmpowermentAfter(ee, change));
  }

  if (workingAge === 0) {
    return (
      <InlineAlert tone="info">{t.notNeeded}</InlineAlert>
    );
  }

  return (
    <div className="space-y-6">
      <FieldSection
        letter="Q"
        title={t.title}
        description={t.description}
      >
        <div className="space-y-5">
          <div className="max-w-sm">
            <YesNoField
              id="ee-interested"
              label={t.interested}
              value={ee.interested}
              onChange={(value) => update({ interested: value })}
              error={error("interested")}
              required={required}
            />
          </div>

          {ee.interested ? (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <SelectField
                  id="ee-activity"
                  label={t.activityType}
                  options={options.eeActivityType}
                  value={ee.activityType}
                  onChange={(value) => update({ activityType: value })}
                  error={error("activityType")}
                  required={required}
                />
                {ee.activityType === "OTHER" ? (
                  <TextField
                    id="ee-activity-other"
                    label={t.describeActivity}
                    value={ee.activityTypeOther}
                    onChange={(value) => update({ activityTypeOther: value })}
                    error={error("activityTypeOther")}
                    required={required}
                  />
                ) : null}
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <YesNoField
                  id="ee-current-business"
                  label={t.currentBusiness}
                  value={ee.hasCurrentBusiness}
                  onChange={(value) => update({ hasCurrentBusiness: value })}
                  error={error("hasCurrentBusiness")}
                  required={required}
                />
                <YesNoField
                  id="ee-experience"
                  label={t.experience}
                  value={ee.hasExperience}
                  onChange={(value) => update({ hasExperience: value })}
                  error={error("hasExperience")}
                  required={required}
                />
              </div>

              <TextAreaField
                id="ee-skills"
                label={t.skills}
                value={ee.skills}
                onChange={(value) => update({ skills: value })}
                error={error("skills")}
                rows={2}
              />

              <div className="grid gap-5 sm:grid-cols-2">
                <YesNoField
                  id="ee-idea"
                  label={t.businessIdea}
                  value={ee.hasBusinessIdea}
                  onChange={(value) => update({ hasBusinessIdea: value })}
                  error={error("hasBusinessIdea")}
                  required={required}
                />
                {ee.hasBusinessIdea ? (
                  <TextAreaField
                    id="ee-idea-text"
                    label={t.describeIdea}
                    value={ee.businessIdea}
                    onChange={(value) => update({ businessIdea: value })}
                    error={error("businessIdea")}
                    rows={2}
                    required={required}
                  />
                ) : null}
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <YesNoField
                  id="ee-workspace"
                  label={t.workspace}
                  value={ee.hasWorkspace}
                  onChange={(value) => update({ hasWorkspace: value })}
                  error={error("hasWorkspace")}
                  required={required}
                />
                <YesNoField
                  id="ee-training"
                  label={t.training}
                  value={ee.willingToTrain}
                  onChange={(value) => update({ willingToTrain: value })}
                  error={error("willingToTrain")}
                  required={required}
                />
                <MoneyField
                  id="ee-capital"
                  label={t.capital}
                  value={ee.capitalRequiredEtb}
                  onChange={(value) => update({ capitalRequiredEtb: value })}
                  error={error("capitalRequiredEtb")}
                />
                <YesNoField
                  id="ee-manage"
                  label={t.manage}
                  value={ee.willingToManage}
                  onChange={(value) => update({ willingToManage: value })}
                  error={error("willingToManage")}
                  required={required}
                />
              </div>

              <div className="max-w-sm">
                <FormField
                  label={t.mode}
                  htmlFor="ee-mode"
                  error={error("preferredMode")}
                  required={required}
                >
                  <SegmentedControl<string>
                    id="ee-mode"
                    value={ee.preferredMode}
                    options={options.eePreferredMode}
                    onValueChange={(value) => update({ preferredMode: value })}
                  />
                </FormField>
              </div>

              <ChipGroup
                id="ee-support"
                label={t.support}
                options={options.eeSupportNeeded}
                value={ee.supportNeeded}
                onChange={(value) => update({ supportNeeded: value })}
                error={error("supportNeeded")}
                required={required}
              />
              {ee.supportNeeded.includes("OTHER") ? (
                <div className="max-w-md">
                  <TextField
                    id="ee-support-other"
                    label={t.describeSupport}
                    value={ee.supportNeededOther}
                    onChange={(value) => update({ supportNeededOther: value })}
                    error={error("supportNeededOther")}
                    required={required}
                  />
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      </FieldSection>
    </div>
  );
}
