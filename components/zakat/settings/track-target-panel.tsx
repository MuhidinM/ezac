"use client";

import { type FormEvent, useState } from "react";
import { RotateCw, Save } from "lucide-react";

import { ErrorAlert } from "@/components/dashboard/error-alert";
import { FormField } from "@/components/dashboard/form-field";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { DetailList, Panel } from "@/components/dashboard/panel";
import { staffRef } from "@/components/zakat/staff-ref";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import { errorMessage, isVersionConflict, VERSION_CONFLICT_MESSAGE } from "@/lib/api/errors";
import { useResource } from "@/lib/api/use-resource";
import { formatDateTime } from "@/lib/beneficiary/format";
import { type TrackTarget, trackTargetProblem } from "@/lib/zakat/track";

const API = "/bff/payments-admin/disbursements/track-target";

/**
 * The Economic empowerment target share of payouts (default 30%), RR 25.3.
 * A policy setting: it applies when saved, with no second ADMIN. A stale
 * version gives 409 VERSION_CONFLICT.
 */
export function TrackTargetPanel() {
  const { data, error, reload } = useResource<TrackTarget>(API);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <Panel
      title="Economic empowerment target"
      description="The share of payouts meant for Economic empowerment; the rest is Direct assistance. Pooling, track changes and payouts warn when the actual share is more than 5 points off. It applies as soon as it is saved."
    >
      <div className="space-y-4">
        <ErrorAlert error={error} onRetry={reload} />
        {notice ? <InlineAlert tone="success">{notice}</InlineAlert> : null}
        {data ? (
          <TrackTargetForm
            key={`${data.version}-${data.eePercent}`}
            target={data}
            onEdit={() => setNotice(null)}
            onReload={reload}
            onSaved={(saved) => {
              setNotice(`Saved. The target is now ${saved}% Economic empowerment.`);
              reload();
            }}
          />
        ) : null}
      </div>
    </Panel>
  );
}

function TrackTargetForm({
  target,
  onEdit,
  onReload,
  onSaved,
}: {
  target: TrackTarget;
  onEdit: () => void;
  onReload: () => void;
  onSaved: (eePercent: number) => void;
}) {
  const [value, setValue] = useState(String(target.eePercent));
  const [problem, setProblem] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [saving, setSaving] = useState(false);
  const fieldProblem = trackTargetProblem(value);
  const unchanged = value.trim() === String(target.eePercent);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (fieldProblem || unchanged) return;
    setSaving(true);
    setProblem(null);
    try {
      await apiClient<TrackTarget>(API, {
        method: "PUT",
        body: JSON.stringify({ eePercent: Number(value.trim()), version: target.version }),
      });
      onSaved(Number(value.trim()));
    } catch (saveError) {
      if (isVersionConflict(saveError)) {
        setStale(true);
        setProblem(VERSION_CONFLICT_MESSAGE);
      } else {
        setProblem(errorMessage(saveError, "Couldn't save the target. Try again."));
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form method="post" onSubmit={save} className="space-y-4">
      <DetailList
        columns={2}
        items={[
          { label: "Current target", value: `${target.eePercent}% Economic empowerment · ${100 - target.eePercent}% Direct assistance` },
          {
            label: "Last changed",
            value: target.updatedAt ? (
              <>
                {formatDateTime(target.updatedAt)}
                {target.updatedByName || target.updatedBy ? <> by {staffRef(target.updatedBy, target.updatedByName)}</> : null}
              </>
            ) : null,
          },
        ]}
      />
      {problem ? (
        <InlineAlert>
          {problem}
          {stale ? (
            <Button type="button" variant="outline" size="sm" className="ml-2" onClick={onReload}>
              <RotateCw />
              Reload
            </Button>
          ) : null}
        </InlineAlert>
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <FormField
          label="Economic empowerment share (%)"
          htmlFor="ee-target"
          required
          error={value.trim() && fieldProblem ? fieldProblem : undefined}
          className="w-64"
        >
          <Input
            id="ee-target"
            type="number"
            min={0}
            max={100}
            step={1}
            inputMode="numeric"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              onEdit();
            }}
            className="tabular-nums"
          />
        </FormField>
        <Button type="submit" loading={saving} loadingText="Saving…" disabled={Boolean(fieldProblem) || unchanged || stale}>
          <Save />
          Save target
        </Button>
      </div>
    </form>
  );
}
