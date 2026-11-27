"use client";

import { FieldSection, MoneyField, NumberField, YesNoField } from "@/components/assessment/fields";
import { LegacyMembersTable, legacyMembers } from "@/components/assessment/household-summary";
import type { StepProps } from "@/components/assessment/step-props";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import type { HouseholdCounts } from "@/lib/api/backoffice-types";
import { usePortalT } from "@/lib/i18n/portal-client";
import {
  AGE_BANDS,
  AGE_BANDS_ERROR,
  MAX_COUNT,
  householdCountErrors,
  type HouseholdCountKey,
} from "@/lib/backoffice/household-counts";

export function StepHousehold({ draft, patch, errors, assessment }: StepProps) {
  const household = draft.household;
  const { t: all, format } = usePortalT();
  const t = all.household;
  const labels = all.householdCounts;
  // What the backend would refuse, shown as the officer types; otherwise the server's own messages.
  const shown = { ...errors, ...householdCountErrors(household, all) };
  const members = legacyMembers(assessment.household);
  const bandSum = AGE_BANDS.reduce<number>((sum, key) => sum + (household[key] ?? 0), 0);

  function count(key: HouseholdCountKey, options: { required?: boolean; hint?: string } = {}) {
    return (
      <NumberField
        id={`household-${key}`}
        label={labels[key]}
        min={key === "totalMembers" ? 1 : 0}
        max={MAX_COUNT}
        step={1}
        value={household[key]}
        onChange={(value) => patch("household", { [key]: value } as Partial<HouseholdCounts>)}
        error={shown[`household.${key}`]}
        hint={options.hint}
        required={options.required}
      />
    );
  }

  return (
    <div className="space-y-6">
      {members ? (
        <InlineAlert tone="info" title={t.previousFormTitle}>
          {t.previousFormBody}
        </InlineAlert>
      ) : null}

      <FieldSection
        letter="D"
        title={t.title}
        description={t.description}
      >
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{count("totalMembers", { required: true })}</div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-navy">{t.byAge}</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              {count("childrenCount", { required: true })}
              {count("workingAgeCount", { required: true })}
              {count("olderPersonsCount", { required: true })}
            </div>
            {shown[AGE_BANDS_ERROR] ? (
              <p className="text-xs text-rose-700">{shown[AGE_BANDS_ERROR]}</p>
            ) : household.totalMembers !== null ? (
              <p className="text-xs text-black/60 tabular-nums">
                {format(t.addsUp, { sum: bandSum, total: household.totalMembers })}
              </p>
            ) : null}
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-navy">{t.children}</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              {count("childrenUnder5Count", { hint: t.under5Hint })}
              {count("schoolAgeChildrenCount", { required: true, hint: t.schoolAgeHint })}
              {count("schoolAgeInSchoolCount", { hint: t.inSchoolHint })}
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-navy">{t.healthCare}</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              {count("disabledCount")}
              {count("chronicallyIllCount")}
              {count("pregnantLactatingCount")}
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-navy">{t.income}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {count("earnersCount")}
              <MoneyField
                id="household-membersMonthlyIncome"
                label={labels.membersMonthlyIncome}
                value={household.membersMonthlyIncome}
                onChange={(value) => patch("household", { membersMonthlyIncome: value })}
                error={shown["household.membersMonthlyIncome"]}
                hint={t.membersIncomeHint}
              />
            </div>
          </fieldset>

          <div className="max-w-sm">
            <YesNoField
              id="female-headed"
              label={t.femaleHeaded}
              value={household.femaleHeadedHousehold}
              onChange={(value) => patch("household", { femaleHeadedHousehold: value })}
              error={shown["household.femaleHeadedHousehold"]}
              required
            />
          </div>
        </div>
      </FieldSection>

      {members ? (
        <FieldSection title={t.previousList} description={t.readOnly}>
          <LegacyMembersTable members={members} />
        </FieldSection>
      ) : null}
    </div>
  );
}
