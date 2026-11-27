"use client";

import { FieldSection, MoneyField, NumberField, YesNoField } from "@/components/assessment/fields";
import { LegacyMembersTable, legacyMembers } from "@/components/assessment/household-summary";
import type { StepProps } from "@/components/assessment/step-props";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import type { HouseholdCounts } from "@/lib/api/backoffice-types";
import {
  AGE_BANDS,
  AGE_BANDS_ERROR,
  HOUSEHOLD_COUNT_LABELS,
  MAX_COUNT,
  householdCountErrors,
  type HouseholdCountKey,
} from "@/lib/backoffice/household-counts";

export function StepHousehold({ draft, patch, errors, assessment }: StepProps) {
  const household = draft.household;
  // What the backend would refuse, shown as the officer types; otherwise the server's own messages.
  const shown = { ...errors, ...householdCountErrors(household) };
  const members = legacyMembers(assessment.household);
  const bandSum = AGE_BANDS.reduce<number>((sum, key) => sum + (household[key] ?? 0), 0);

  function count(key: HouseholdCountKey, options: { required?: boolean; hint?: string } = {}) {
    return (
      <NumberField
        id={`household-${key}`}
        label={HOUSEHOLD_COUNT_LABELS[key]}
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
        <InlineAlert tone="info" title="Recorded with the previous form">
          This assessment listed each member; the list is at the bottom, read-only. Check the counts below: saving
          this step records the household as counts instead.
        </InlineAlert>
      ) : null}

      <FieldSection
        letter="D"
        title="Household summary"
        description="Count everyone who lives and eats together, the applicant included."
      >
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{count("totalMembers", { required: true })}</div>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-navy">By age</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              {count("childrenCount", { required: true })}
              {count("workingAgeCount", { required: true })}
              {count("olderPersonsCount", { required: true })}
            </div>
            {shown[AGE_BANDS_ERROR] ? (
              <p className="text-xs text-rose-700">{shown[AGE_BANDS_ERROR]}</p>
            ) : household.totalMembers !== null ? (
              <p className="text-xs text-black/60">
                Adds up to <span className="tabular-nums">{bandSum}</span> of{" "}
                <span className="tabular-nums">{household.totalMembers}</span>.
              </p>
            ) : null}
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-navy">Children</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              {count("childrenUnder5Count", { hint: "Of the children (0–17)." })}
              {count("schoolAgeChildrenCount", { required: true, hint: "Aged 7 to 18." })}
              {count("schoolAgeInSchoolCount", { hint: "Of the school-age children." })}
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-navy">Health and care</legend>
            <div className="grid gap-4 sm:grid-cols-3">
              {count("disabledCount")}
              {count("chronicallyIllCount")}
              {count("pregnantLactatingCount")}
            </div>
          </fieldset>

          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-navy">Income</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {count("earnersCount")}
              <MoneyField
                id="household-membersMonthlyIncome"
                label={HOUSEHOLD_COUNT_LABELS.membersMonthlyIncome}
                value={household.membersMonthlyIncome}
                onChange={(value) => patch("household", { membersMonthlyIncome: value })}
                error={shown["household.membersMonthlyIncome"]}
                hint="Compared with the income step: a gap of more than 20% raises a warning at submission."
              />
            </div>
          </fieldset>

          <div className="max-w-sm">
            <YesNoField
              id="female-headed"
              label="Female-headed household"
              value={household.femaleHeadedHousehold}
              onChange={(value) => patch("household", { femaleHeadedHousehold: value })}
              error={shown["household.femaleHeadedHousehold"]}
              required
            />
          </div>
        </div>
      </FieldSection>

      {members ? (
        <FieldSection title="Previous member list" description="Read-only.">
          <LegacyMembersTable members={members} />
        </FieldSection>
      ) : null}
    </div>
  );
}
