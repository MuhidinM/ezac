"use client";

import {
  ChipGroup,
  FieldSection,
  MoneyField,
  TextField,
} from "@/components/assessment/fields";
import type { StepProps } from "@/components/assessment/step-props";
import type { AssessmentSections } from "@/lib/api/backoffice-types";
import { formatEtb } from "@/lib/backoffice/format";
import { usePortalT } from "@/lib/i18n/portal-client";

type Income = AssessmentSections["income"];
type Expenditure = AssessmentSections["expenditure"];

/** Section E's lines, in the order of the paper form. */
const INCOME_FIELDS: Exclude<keyof Income, "otherText">[] = [
  "salary",
  "selfEmployment",
  "agriculture",
  "livestock",
  "smallBusiness",
  "casualLabour",
  "remittances",
  "pension",
  "other",
];

/** Section F's lines. */
const EXPENDITURE_FIELDS: Exclude<keyof Expenditure, "otherText">[] = [
  "food",
  "rent",
  "utilities",
  "education",
  "medical",
  "transportation",
  "clothing",
  "debtRepayment",
  "other",
];

function sum(values: (number | null)[]) {
  return values.reduce<number>((total, value) => total + (value ?? 0), 0);
}

export function StepFinance({ draft, patch, errors }: StepProps) {
  const income = draft.income;
  const expenditure = draft.expenditure;
  const { t: all, format, options } = usePortalT();
  const t = all.finance;

  const totalIncome = sum(INCOME_FIELDS.map((key) => income[key]));
  const totalExpenditure = sum(EXPENDITURE_FIELDS.map((key) => expenditure[key]));
  const membersIncome = draft.household.membersMonthlyIncome;

  return (
    <div className="space-y-6">
      <FieldSection
        letter="E"
        title={t.incomeTitle}
        description={t.incomeDescription}
        aside={<TotalChip label={t.totalIncome} value={totalIncome} />}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {INCOME_FIELDS.map((key) => (
            <MoneyField
              key={key}
              id={`income-${key}`}
              label={t.income[key]}
              value={income[key]}
              onChange={(value) => patch("income", { [key]: value })}
              error={errors[`income.${key}`]}
            />
          ))}
          {(income.other ?? 0) > 0 ? (
            <TextField
              id="income-other-text"
              label={t.describeOtherIncome}
              value={income.otherText}
              onChange={(value) => patch("income", { otherText: value })}
              error={errors["income.otherText"]}
              className="sm:col-span-2 lg:col-span-3"
              required
            />
          ) : null}
        </div>
        {membersIncome !== null ? (
          <p className="mt-4 text-xs text-black/60">{format(t.membersIncomeNote, { amount: formatEtb(membersIncome) })}</p>
        ) : null}
      </FieldSection>

      <FieldSection
        letter="F"
        title={t.expenditureTitle}
        description={t.expenditureDescription}
        aside={<TotalChip label={t.totalExpenditure} value={totalExpenditure} />}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {EXPENDITURE_FIELDS.map((key) => (
            <MoneyField
              key={key}
              id={`expenditure-${key}`}
              label={t.expenditure[key]}
              value={expenditure[key]}
              onChange={(value) => patch("expenditure", { [key]: value })}
              error={errors[`expenditure.${key}`]}
            />
          ))}
          {(expenditure.other ?? 0) > 0 ? (
            <TextField
              id="expenditure-other-text"
              label={t.describeOtherSpending}
              value={expenditure.otherText}
              onChange={(value) => patch("expenditure", { otherText: value })}
              error={errors["expenditure.otherText"]}
              className="sm:col-span-2 lg:col-span-3"
              required
            />
          ) : null}
        </div>
      </FieldSection>

      <FieldSection letter="G" title={t.assetsTitle} description={t.assetsDescription}>
        <div className="space-y-4">
          <ChipGroup
            id="assets-owned"
            label={t.ownedAssets}
            options={options.assets}
            value={draft.assets.owned}
            onChange={(owned) =>
              patch("assets", {
                owned,
                otherText: owned.includes("other") ? draft.assets.otherText : null,
              })
            }
            error={errors["assets.owned"]}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {draft.assets.owned.includes("other") ? (
              <TextField
                id="assets-other-text"
                label={t.otherAssets}
                value={draft.assets.otherText}
                onChange={(value) => patch("assets", { otherText: value })}
                error={errors["assets.otherText"]}
                required
              />
            ) : null}
            <MoneyField
              id="assets-value"
              label={t.estimatedTotalValue}
              value={draft.assets.estimatedTotalValue}
              onChange={(value) => patch("assets", { estimatedTotalValue: value })}
              error={errors["assets.estimatedTotalValue"]}
            />
          </div>
        </div>
      </FieldSection>
    </div>
  );
}

function TotalChip({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-black/[0.03] px-3 py-1.5 text-end">
      <p className="text-xs font-medium text-black/60">{label}</p>
      <p className="text-sm font-semibold text-navy tabular-nums">{formatEtb(value)}</p>
    </div>
  );
}
