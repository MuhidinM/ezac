"use client";

import { useState } from "react";

import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { FormField } from "@/components/dashboard/form-field";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { PoolEntry, PoolTrack } from "@/lib/api/backoffice-types";
import { apiClientWithWarnings } from "@/lib/api/client";
import { labelFor, POOL_TRACK } from "@/lib/backoffice/options";
import { splitWarningText, trackChangeProblem, trackOf, trackPath } from "@/lib/zakat/track";

/**
 * "Change track" on a pool row (ADMIN, RR 25.3): PATCH …/track with the new
 * track, a reason and the row's version. The answer may carry a non-blocking
 * TRACK_SPLIT_OFF_TARGET warning, handed to the page as text.
 */
export function ChangeTrackDialog({
  api,
  entry,
  onClose,
  onChanged,
  onStale,
}: {
  /** The pool API base, e.g. /bff/backoffice/admin/pool. */
  api: string;
  entry: PoolEntry;
  onClose: () => void;
  onChanged: (track: PoolTrack, warning: string | null) => void;
  /** The row changed meanwhile (409 VERSION_CONFLICT) or left the pool: reload the list. */
  onStale: () => void;
}) {
  const current = trackOf(entry);
  const [track, setTrack] = useState<PoolTrack>(current === "DIRECT_ASSISTANCE" ? "ECONOMIC_EMPOWERMENT" : "DIRECT_ASSISTANCE");
  const [reason, setReason] = useState("");
  const name = entry.fullName ?? "This household";

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Change track"
      description={
        <>
          <strong>{name}</strong> is on <strong>{labelFor(POOL_TRACK, current)}</strong>. Payouts prepared from now on
          copy the new track; payouts already made keep theirs.
        </>
      }
      confirmLabel="Change track"
      confirmDisabled={track === current || !reason.trim()}
      onConfirm={async () => {
        try {
          const { warnings } = await apiClientWithWarnings<PoolEntry>(trackPath(api, entry), {
            method: "PATCH",
            body: JSON.stringify({ track, reason: reason.trim(), version: entry.version ?? undefined }),
          });
          onChanged(track, splitWarningText(warnings));
        } catch (error) {
          const problem = trackChangeProblem(error);
          if (problem) {
            // Stale, paid or no longer open: the row on screen is out of date.
            onStale();
            throw new Error(problem);
          }
          throw error;
        }
      }}
    >
      <div className="space-y-4">
        <FormField label="New track" htmlFor="track-new" required>
          <NativeSelect id="track-new" value={track} onChange={(event) => setTrack(event.target.value as PoolTrack)}>
            {POOL_TRACK.map((option) => (
              <option key={option.value} value={option.value} disabled={option.value === current}>
                {option.label}
                {option.value === current ? " (current)" : ""}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label="Reason" htmlFor="track-reason" required hint="Recorded in the audit log with the change">
          <Textarea id="track-reason" maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} />
        </FormField>
      </div>
    </ConfirmDialog>
  );
}
