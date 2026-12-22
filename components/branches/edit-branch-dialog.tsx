"use client";

import { type FormEvent, useState } from "react";

import { FormField } from "@/components/dashboard/form-field";
import { InlineAlert } from "@/components/dashboard/inline-alert";
import { VersionConflictAlert } from "@/components/staff/version-conflict-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api/client";
import { ApiError, errorMessage, fieldErrorMap, isVersionConflict } from "@/lib/api/errors";
import type { Branch } from "@/lib/api/types";
import { branchCodeProblem, maskBranchCode } from "@/lib/branches/branch-code";
import { branchContact } from "@/lib/branches/contact";
import { withVersion } from "@/lib/branches/version";

/** Edit branch details. Region and the officer's phone (their login) are fixed. */
export function EditBranchDialog({
  branch,
  open,
  onOpenChange,
  onSaved,
  onReload,
}: {
  branch: Branch;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (branch: Branch) => void;
  /** Loads the branch again after someone else changed it. */
  onReload: () => void;
}) {
  const initial = {
    name: branch.name ?? "",
    code: branch.code ?? "",
    zone: branch.zone ?? "",
    woreda: branch.woreda ?? "",
    officerFullName: branchContact(branch).fullName ?? "",
    officerEmail: branchContact(branch).email ?? "",
  };
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Start from the saved branch every time the dialog opens. The page opens it
  // by setting `open`, which never calls onOpenChange, and the dialog stays
  // mounted while closed: without this a cancelled edit came back next time.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm(initial);
      setError(null);
      setFieldErrors({});
      setConflict(false);
    }
  }

  function set(key: keyof typeof initial, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const changed = Object.fromEntries(
      Object.entries(form)
        .map(([key, value]) => [key, value.trim()] as const)
        .filter(([key, value]) => value !== initial[key as keyof typeof initial].trim()),
    );
    if (Object.keys(changed).length === 0) {
      onOpenChange(false);
      return;
    }
    if ("code" in changed) {
      const codeProblem = branchCodeProblem(changed.code);
      if (codeProblem) {
        setFieldErrors({ code: codeProblem });
        return;
      }
      changed.code = changed.code.toUpperCase();
    }
    setIsSaving(true);
    setError(null);
    setFieldErrors({});
    setConflict(false);
    try {
      // The version from the last load; the saved branch carries the next one.
      const updated = await apiClient<Branch>(
        `/bff/backoffice/admin/branches/${encodeURIComponent(branch.id)}`,
        { method: "PATCH", body: JSON.stringify(withVersion(changed, branch)) },
      );
      onSaved(updated);
      onOpenChange(false);
    } catch (saveError) {
      if (isVersionConflict(saveError)) {
        setConflict(true);
        return;
      }
      setError(errorMessage(saveError, "Failed to update branch"));
      if (saveError instanceof ApiError) setFieldErrors(fieldErrorMap(saveError.errors));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <form method="post" onSubmit={onSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="text-navy">Edit branch</DialogTitle>
            <DialogDescription>
              The region ({branch.region ?? "—"}) and the officer&apos;s login phone ({branchContact(branch).phone ?? "—"}) can&apos;t be changed.
              The officer&apos;s name here is also the name on their login.
            </DialogDescription>
          </DialogHeader>
          {error ? <InlineAlert>{error}</InlineAlert> : null}
          {conflict ? (
            <VersionConflictAlert
              onReload={() => {
                setConflict(false);
                onReload();
              }}
            />
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Branch name" htmlFor="eb-name" required error={fieldErrors.name}>
              <Input id="eb-name" value={form.name} onChange={(e) => set("name", e.target.value)} required />
            </FormField>
            <FormField
              label="Branch code"
              htmlFor="eb-code"
              required
              hint={
                initial.code
                  ? "2-4 letters, unique. Only codes generated from now on use a new one; issued codes keep working."
                  : "2-4 letters, unique. Needed before this branch can generate household codes."
              }
              error={fieldErrors.code}
            >
              <Input
                id="eb-code"
                value={form.code}
                onChange={(e) => set("code", maskBranchCode(e.target.value))}
                placeholder="ADA"
                autoComplete="off"
                maxLength={4}
                className="font-mono uppercase"
                required
              />
            </FormField>
            <FormField label="Zone" htmlFor="eb-zone" required error={fieldErrors.zone}>
              <Input id="eb-zone" value={form.zone} onChange={(e) => set("zone", e.target.value)} required />
            </FormField>
            <FormField label="Woreda" htmlFor="eb-woreda" required error={fieldErrors.woreda}>
              <Input id="eb-woreda" value={form.woreda} onChange={(e) => set("woreda", e.target.value)} required />
            </FormField>
            <FormField label="Officer full name" htmlFor="eb-officer" required error={fieldErrors.officerFullName}>
              <Input id="eb-officer" value={form.officerFullName} onChange={(e) => set("officerFullName", e.target.value)} required />
            </FormField>
            <FormField label="Officer email" htmlFor="eb-email" error={fieldErrors.officerEmail}>
              <Input id="eb-email" type="email" value={form.officerEmail} onChange={(e) => set("officerEmail", e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={isSaving} loadingText="Saving…">
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
