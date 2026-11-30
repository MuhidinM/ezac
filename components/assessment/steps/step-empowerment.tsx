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
import {
  DEFAULT_CAPITAL_MAX_ETB,
  economicEmpowermentProblems,
  eeRequiredFields,
} from "@/lib/backoffice/economic-empowerment";
import { usePortalT } from "@/lib/i18n/portal-client";

/** Section Q: twelve short questions on whether the household suits an economic empowerment programme. */
export function StepEmpowerment({ draft, patch, errors }: StepProps) {
  const ee = draft.economicEmpowerment;
  const { t: all, options } = usePortalT();
  const t = all.empowerment;
  const workingAge = draft.household.workingAgeCount;
  // What the backend requires at submit (answer 7.2); everything else is optional.
  const requiredFields = eeRequiredFields(ee, workingAge);
  const required = (key: keyof EconomicEmpowerment) => requiredFields.has(key);
  // Texts over 500 characters and a capital out of bounds, as they are typed (7.1).
  // The limit is the default capital_max_etb: the scoring config is ADMIN-only,
  // and the server checks the configured limit on every save.
  const problems = economicEmpowermentProblems(ee, t, DEFAULT_CAPITAL_MAX_ETB);
  const error = (key: keyof EconomicEmpowerment) => errors[`economicEmpowerment.${key}`] ?? problems[key];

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
              required={required("interested")}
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
                  required={required("activityType")}
                />
                {ee.activityType === "other" ? (
                  <TextField
                    id="ee-activity-other"
                    label={t.describeActivity}
                    value={ee.activityTypeOther}
                    onChange={(value) => update({ activityTypeOther: value })}
                    error={error("activityTypeOther")}
                    required={required("activityTypeOther")}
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
                  required={required("hasCurrentBusiness")}
                />
                <YesNoField
                  id="ee-experience"
                  label={t.experience}
                  value={ee.hasExperience}
                  onChange={(value) => update({ hasExperience: value })}
                  error={error("hasExperience")}
                  required={required("hasExperience")}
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
                  required={required("hasBusinessIdea")}
                />
                {ee.hasBusinessIdea ? (
                  <TextAreaField
                    id="ee-idea-text"
                    label={t.describeIdea}
                    value={ee.businessIdea}
                    onChange={(value) => update({ businessIdea: value })}
                    error={error("businessIdea")}
                    rows={2}
                    required={required("businessIdea")}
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
                  required={required("hasWorkspace")}
                />
                <YesNoField
                  id="ee-training"
                  label={t.training}
                  value={ee.willingToTrain}
                  onChange={(value) => update({ willingToTrain: value })}
                  error={error("willingToTrain")}
                  required={required("willingToTrain")}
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
                  required={required("willingToManage")}
                />
              </div>

              <div className="max-w-sm">
                <FormField
                  label={t.mode}
                  htmlFor="ee-mode"
                  error={error("preferredMode")}
                  required={required("preferredMode")}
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
                required={required("supportNeeded")}
              />
              {ee.supportNeeded.includes("other") ? (
                <div className="max-w-md">
                  <TextField
                    id="ee-support-other"
                    label={t.describeSupport}
                    value={ee.supportNeededOther}
                    onChange={(value) => update({ supportNeededOther: value })}
                    error={error("supportNeededOther")}
                    required={required("supportNeededOther")}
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
