"use client";

import { FieldSection, NumberField, SelectField, TextField } from "@/components/assessment/fields";
import type { StepProps } from "@/components/assessment/step-props";
import { usePortalT } from "@/lib/i18n/portal-client";

export function StepHousing({ draft, patch, errors }: StepProps) {
  const housing = draft.housing;
  const err = (key: string) => errors[`housing.${key}`];
  const { t: all, options } = usePortalT();
  const t = all.housing;

  return (
    <FieldSection letter="H" title={t.title}>
      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        <SelectField
          id="tenure"
          label={t.tenure}
          options={options.tenure}
          value={housing.tenure}
          onChange={(value) => patch("housing", { tenure: value })}
          error={err("tenure")}
          required
        />
        <NumberField
          id="rooms"
          label={t.rooms}
          step={1}
          min={0}
          value={housing.rooms}
          onChange={(value) => patch("housing", { rooms: value })}
          error={err("rooms")}
          required
        />
        <SelectField
          id="floor"
          label={t.floor}
          options={options.floorType}
          value={housing.floorType}
          onChange={(value) => patch("housing", { floorType: value })}
          error={err("floorType")}
          required
        />

        <WithOther
          selectId="roof"
          label={t.roof}
          options={options.roofType}
          value={housing.roofType}
          otherValue={housing.roofOtherText}
          onChange={(value) =>
            patch("housing", { roofType: value, roofOtherText: value === "other" ? housing.roofOtherText : null })
          }
          onOtherChange={(value) => patch("housing", { roofOtherText: value })}
          error={err("roofType")}
          otherError={err("roofOtherText")}
        />
        <WithOther
          selectId="wall"
          label={t.walls}
          options={options.wallType}
          value={housing.wallType}
          otherValue={housing.wallOtherText}
          onChange={(value) =>
            patch("housing", { wallType: value, wallOtherText: value === "other" ? housing.wallOtherText : null })
          }
          onOtherChange={(value) => patch("housing", { wallOtherText: value })}
          error={err("wallType")}
          otherError={err("wallOtherText")}
        />
        <WithOther
          selectId="water"
          label={t.water}
          options={options.waterSource}
          value={housing.waterSource}
          otherValue={housing.waterOtherText}
          onChange={(value) =>
            patch("housing", { waterSource: value, waterOtherText: value === "other" ? housing.waterOtherText : null })
          }
          onOtherChange={(value) => patch("housing", { waterOtherText: value })}
          error={err("waterSource")}
          otherError={err("waterOtherText")}
        />

        <SelectField
          id="toilet"
          label={t.toilet}
          options={options.toiletType}
          value={housing.toiletType}
          onChange={(value) => patch("housing", { toiletType: value })}
          error={err("toiletType")}
          required
        />
        <SelectField
          id="electricity"
          label={t.electricity}
          options={options.electricitySource}
          value={housing.electricitySource}
          onChange={(value) => patch("housing", { electricitySource: value })}
          error={err("electricitySource")}
          required
        />
        <WithOther
          selectId="fuel"
          label={t.cookingFuel}
          options={options.cookingFuel}
          value={housing.cookingFuel}
          otherValue={housing.cookingFuelOtherText}
          onChange={(value) =>
            patch("housing", {
              cookingFuel: value,
              cookingFuelOtherText: value === "other" ? housing.cookingFuelOtherText : null,
            })
          }
          onOtherChange={(value) => patch("housing", { cookingFuelOtherText: value })}
          error={err("cookingFuel")}
          otherError={err("cookingFuelOtherText")}
        />
      </div>
    </FieldSection>
  );
}

function WithOther({
  selectId,
  label,
  options,
  value,
  otherValue,
  onChange,
  onOtherChange,
  error,
  otherError,
}: {
  selectId: string;
  label: string;
  options: Parameters<typeof SelectField>[0]["options"];
  value: string | null;
  otherValue: string | null;
  onChange: (value: string | null) => void;
  onOtherChange: (value: string | null) => void;
  error?: string;
  otherError?: string;
}) {
  const { t } = usePortalT();
  return (
    <div className="space-y-2">
      <SelectField
        id={selectId}
        label={label}
        options={options}
        value={value}
        onChange={onChange}
        error={error}
        required
      />
      {value === "other" ? (
        <TextField
          id={`${selectId}-other`}
          label={<span className="text-black/60">{t.form.specify}</span>}
          value={otherValue}
          onChange={onOtherChange}
          error={otherError}
          required
        />
      ) : null}
    </div>
  );
}
