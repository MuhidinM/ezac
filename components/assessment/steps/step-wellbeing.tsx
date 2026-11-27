"use client";

import { ChipGroup, FieldSection, SelectField, YesNoField } from "@/components/assessment/fields";
import type { StepProps } from "@/components/assessment/step-props";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { hasSchoolAgeChildren } from "@/lib/backoffice/assessment-steps";
import { usePortalT } from "@/lib/i18n/portal-client";

export function StepWellbeing({ draft, patch, errors }: StepProps) {
  const food = draft.foodSecurity;
  const health = draft.health;
  const education = draft.education;
  const showEducation = hasSchoolAgeChildren(draft.household);
  const needsReasons =
    education.childrenSchoolAttendance === "some" || education.childrenSchoolAttendance === "none";

  const { t: all, format, options } = usePortalT();
  const t = all.wellbeing;
  const auto = (value: boolean) => format(all.form.auto, { value: value ? all.form.yes : all.form.no });

  // "Auto" follows the counts on the household step.
  const illFromCounts = (draft.household.chronicallyIllCount ?? 0) > 0;
  const disabilityFromCounts = (draft.household.disabledCount ?? 0) > 0;

  return (
    <div className="space-y-6">
      <FieldSection letter="I" title={t.foodTitle}>
        <div className="grid gap-5 sm:grid-cols-2">
          <SelectField
            id="meals"
            label={t.meals}
            options={options.mealsPerDay}
            value={food.mealsPerDay}
            onChange={(value) => patch("foodSecurity", { mealsPerDay: value })}
            error={errors["foodSecurity.mealsPerDay"]}
            required
          />
          <YesNoField
            id="shortage"
            label={t.shortage}
            value={food.foodShortageLastMonth}
            onChange={(value) => patch("foodSecurity", { foodShortageLastMonth: value })}
            error={errors["foodSecurity.foodShortageLastMonth"]}
            required
          />
          <YesNoField
            id="skipped"
            label={t.skipped}
            value={food.skippedMeals}
            onChange={(value) => patch("foodSecurity", { skippedMeals: value })}
            error={errors["foodSecurity.skippedMeals"]}
            required
          />
          <YesNoField
            id="assistance"
            label={t.assistance}
            value={food.receivedFoodAssistance}
            onChange={(value) => patch("foodSecurity", { receivedFoodAssistance: value })}
            error={errors["foodSecurity.receivedFoodAssistance"]}
            required
          />
        </div>
      </FieldSection>

      <FieldSection letter="J" title={t.healthTitle}>
        <div className="grid gap-5 sm:grid-cols-2">
          <YesNoField
            id="chronic"
            label={t.chronic}
            autoLabel={auto(illFromCounts)}
            hint={t.chronicHint}
            value={health.chronicIllness}
            onChange={(value) => patch("health", { chronicIllness: value })}
            error={errors["health.chronicIllness"]}
          />
          <YesNoField
            id="disability"
            label={t.disability}
            autoLabel={auto(disabilityFromCounts)}
            hint={t.disabilityHint}
            value={health.disability}
            onChange={(value) => patch("health", { disability: value })}
            error={errors["health.disability"]}
          />
          <YesNoField
            id="medical-unaffordable"
            label={t.medicalUnaffordable}
            value={health.medicalExpensesUnaffordable}
            onChange={(value) => patch("health", { medicalExpensesUnaffordable: value })}
            error={errors["health.medicalExpensesUnaffordable"]}
            required
          />
          <YesNoField
            id="insurance"
            label={t.insurance}
            value={health.hasHealthInsurance}
            onChange={(value) => patch("health", { hasHealthInsurance: value })}
            error={errors["health.hasHealthInsurance"]}
            required
          />
        </div>
      </FieldSection>

      <FieldSection letter="K" title={t.educationTitle}>
        {showEducation ? (
          <div className="space-y-5">
            <div className="max-w-sm">
              <SelectField
                id="attendance"
                label={t.attendance}
                options={options.schoolAttendance.filter((option) => option.value !== "not_applicable")}
                value={education.childrenSchoolAttendance}
                onChange={(value) =>
                  patch("education", {
                    childrenSchoolAttendance: value,
                    nonAttendanceReasons:
                      value === "some" || value === "none" ? education.nonAttendanceReasons : [],
                  })
                }
                error={errors["education.childrenSchoolAttendance"]}
                required
              />
            </div>
            {needsReasons ? (
              <ChipGroup
                id="non-attendance"
                label={t.reasons}
                options={options.nonAttendanceReasons}
                value={education.nonAttendanceReasons}
                onChange={(value) => patch("education", { nonAttendanceReasons: value })}
                error={errors["education.nonAttendanceReasons"]}
                required
              />
            ) : null}
          </div>
        ) : (
          <InlineAlert tone="info">{t.notApplicable}</InlineAlert>
        )}
      </FieldSection>
    </div>
  );
}
