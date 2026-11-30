"use client";

import { type KeyboardEvent, useState } from "react";

import { FormField } from "@/components/dashboard/form-field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { capitalRangeProblem, type EeFilterState, type HouseholdEeFilterState } from "@/lib/backoffice/list-filters";
import { EE_ACTIVITY_TYPE, EE_PREFERRED_MODE, EE_READINESS, type Option } from "@/lib/backoffice/options";

function Choices({ options }: { options: Option[] }) {
  return (
    <>
      <option value="">Any</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </>
  );
}

/**
 * EE interest and readiness: the only two EE filters the households list
 * takes (answer 7.9).
 */
export function EeInterestReadinessFields({
  value,
  onChange,
  idPrefix,
}: {
  value: HouseholdEeFilterState;
  onChange: (changes: Partial<HouseholdEeFilterState>) => void;
  idPrefix: string;
}) {
  return (
    <>
      <FormField label="EE interest" htmlFor={`${idPrefix}-ee-interested`}>
        <NativeSelect
          id={`${idPrefix}-ee-interested`}
          value={value.eeInterested}
          onChange={(event) => onChange({ eeInterested: event.target.value })}
        >
          <option value="">Any</option>
          <option value="true">Interested</option>
          <option value="false">Not interested</option>
        </NativeSelect>
      </FormField>
      <FormField label="EE readiness" htmlFor={`${idPrefix}-ee-readiness`}>
        <NativeSelect
          id={`${idPrefix}-ee-readiness`}
          value={value.eeReadiness}
          onChange={(event) => onChange({ eeReadiness: event.target.value })}
        >
          <Choices options={EE_READINESS} />
        </NativeSelect>
      </FormField>
    </>
  );
}

/**
 * The Economic empowerment filters (RR 25.3) of the Assessments and Pool
 * lists, as fields for a list's Filters grid. The capital range is applied on
 * Enter or when a box is left, like the
 * score range, and left out of the request while it can't match.
 */
export function EeFilterFields({
  value,
  onChange,
  idPrefix,
}: {
  value: EeFilterState;
  onChange: (changes: Partial<EeFilterState>) => void;
  /** Keeps the field ids unique on the page. */
  idPrefix: string;
}) {
  const [draft, setDraft] = useState({ min: value.eeCapitalMin, max: value.eeCapitalMax });
  // Take the URL's value when it changes from elsewhere (Clear, Back, a link).
  const [synced, setSynced] = useState({ min: value.eeCapitalMin, max: value.eeCapitalMax });
  if (synced.min !== value.eeCapitalMin || synced.max !== value.eeCapitalMax) {
    setSynced({ min: value.eeCapitalMin, max: value.eeCapitalMax });
    setDraft({ min: value.eeCapitalMin, max: value.eeCapitalMax });
  }
  const problem = capitalRangeProblem(draft.min, draft.max);
  const pending = draft.min.trim() !== value.eeCapitalMin || draft.max.trim() !== value.eeCapitalMax;

  function commit() {
    if (!pending) return;
    onChange({ eeCapitalMin: draft.min.trim(), eeCapitalMax: draft.max.trim() });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      // Inside a search form, Enter would also submit it.
      event.preventDefault();
      commit();
    }
  }

  return (
    <>
      <EeInterestReadinessFields value={value} onChange={onChange} idPrefix={idPrefix} />
      <FormField label="EE activity" htmlFor={`${idPrefix}-ee-activity`}>
        <NativeSelect
          id={`${idPrefix}-ee-activity`}
          value={value.eeActivityType}
          onChange={(event) => onChange({ eeActivityType: event.target.value })}
        >
          <Choices options={EE_ACTIVITY_TYPE} />
        </NativeSelect>
      </FormField>
      <FormField label="Individual or group" htmlFor={`${idPrefix}-ee-mode`}>
        <NativeSelect
          id={`${idPrefix}-ee-mode`}
          value={value.eePreferredMode}
          onChange={(event) => onChange({ eePreferredMode: event.target.value })}
        >
          <Choices options={EE_PREFERRED_MODE} />
        </NativeSelect>
      </FormField>
      <FormField
        label="Capital needed (ETB)"
        htmlFor={`${idPrefix}-ee-capital-min`}
        error={problem}
        hint={problem ? undefined : pending ? "Press Enter or leave the box to apply" : undefined}
      >
        <div className="flex items-center gap-2">
          <Input
            id={`${idPrefix}-ee-capital-min`}
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Min"
            value={draft.min}
            onChange={(event) => setDraft((prev) => ({ ...prev, min: event.target.value }))}
            onKeyDown={onKeyDown}
            onBlur={commit}
            className="bg-white"
          />
          <span aria-hidden="true" className="text-black/40">–</span>
          <Input
            type="number"
            min={0}
            inputMode="numeric"
            placeholder="Max"
            aria-label="Maximum capital needed"
            value={draft.max}
            onChange={(event) => setDraft((prev) => ({ ...prev, max: event.target.value }))}
            onKeyDown={onKeyDown}
            onBlur={commit}
            className="bg-white"
          />
        </div>
      </FormField>
    </>
  );
}
