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
import type { FieldOfficer } from "@/lib/api/backoffice-types";
import { apiClient } from "@/lib/api/client";
import { ApiError, errorMessage, fieldErrorMap, isVersionConflict } from "@/lib/api/errors";
import { withVersion } from "@/lib/branches/version";

/** Edit name and email; the phone is the login and can't change. */
export function EditOfficerDialog({
  officer,
  open,
  onOpenChange,
  onSaved,
  onReload,
}: {
  officer: FieldOfficer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (officer: FieldOfficer) => void;
  /** Loads the officer again after someone else changed them. */
  onReload: () => void;
}) {
  const [fullName, setFullName] = useState(officer.fullName);
  const [email, setEmail] = useState(officer.email ?? "");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [conflict, setConflict] = useState(false);

  // Start from the saved officer every time the dialog opens. The page opens it
  // by setting `open`, which never calls onOpenChange, and the dialog stays
  // mounted while closed: without this a cancelled edit came back next time.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setFullName(officer.fullName);
      setEmail(officer.email ?? "");
      setError(null);
      setFieldErrors({});
      setConflict(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body: { fullName?: string; email?: string } = {};
    if (fullName.trim() !== officer.fullName) body.fullName = fullName.trim();
    if (email.trim() !== (officer.email ?? "")) body.email = email.trim();
    if (Object.keys(body).length === 0) {
      onOpenChange(false);
      return;
    }
    setIsSaving(true);
    setError(null);
    setFieldErrors({});
    setConflict(false);
    try {
      const updated = await apiClient<FieldOfficer>(
        `/bff/backoffice/admin/field-officers/${encodeURIComponent(officer.id)}`,
        { method: "PATCH", body: JSON.stringify(withVersion(body, officer)) },
      );
      onSaved({ ...officer, ...updated });
      onOpenChange(false);
    } catch (saveError) {
      if (isVersionConflict(saveError)) {
        setConflict(true);
        return;
      }
      setError(
        saveError instanceof ApiError && saveError.status >= 500
          ? "The changes couldn't be saved because of a problem on the server, and nothing was changed. If this keeps happening, tell the system team."
          : errorMessage(saveError, "Failed to update officer"),
      );
      if (saveError instanceof ApiError) setFieldErrors(fieldErrorMap(saveError.errors));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form method="post" onSubmit={onSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-navy">Edit field officer</DialogTitle>
            <DialogDescription>
              The phone number ({officer.phone ?? "—"}) is the login and can&apos;t be changed. The name here is also the name on their login.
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
          <FormField label="Full name" htmlFor="eo-name" required error={fieldErrors.fullName}>
            <Input id="eo-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </FormField>
          <FormField label="Email" htmlFor="eo-email" required error={fieldErrors.email}>
            <Input id="eo-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </FormField>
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
