"use client";

import { type ReactNode, useRef, useState } from "react";
import { FileSpreadsheet } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  BULK_IMPORT_ACCEPT,
  BULK_IMPORT_EXTENSIONS,
  BULK_IMPORT_TYPES,
  MAX_BULK_IMPORT_SIZE,
} from "@/lib/registration/constants";

type BulkImportUploadProps = {
  onFileSelect: (file: File | null) => void;
  disabled?: boolean;
  /** The file picker's filter; defaults to CSV and Excel. */
  accept?: string;
  /** Why a file is refused, or null; defaults to CSV/Excel up to 5 MB. */
  validate?: (file: File) => string | null;
  /** Button text. */
  label?: ReactNode;
  /** Line under the button. */
  hint?: ReactNode;
  /** Show the file as chosen (a parent that clears it after use passes null). */
  file?: File | null;
};

function hasAllowedExtension(filename: string): boolean {
  const lower = filename.toLowerCase();
  return BULK_IMPORT_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function validateBulkImportFile(file: File): string | null {
  if (!hasAllowedExtension(file.name)) {
    return "Only CSV and Excel files (.csv, .xls, .xlsx) are supported.";
  }

  if (
    file.type &&
    !BULK_IMPORT_TYPES.includes(file.type) &&
    file.type !== "application/octet-stream"
  ) {
    return "Unsupported file type.";
  }

  if (file.size > MAX_BULK_IMPORT_SIZE) {
    return "File is too large. Maximum size is 5 MB.";
  }

  return null;
}

export function BulkImportUpload({
  onFileSelect,
  disabled = false,
  accept = BULK_IMPORT_ACCEPT,
  validate = validateBulkImportFile,
  label = "Import from CSV or Excel",
  hint = "Bulk import support coming soon. Select a file to prepare for import.",
  file,
}: BulkImportUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shownFile = file === undefined ? selectedFile : file;

  function handleFileChange(nextFile: File | null) {
    if (!nextFile) {
      setSelectedFile(null);
      setError(null);
      onFileSelect(null);
      return;
    }

    const validationError = validate(nextFile);
    if (validationError) {
      setSelectedFile(null);
      setError(validationError);
      onFileSelect(null);
      return;
    }

    setSelectedFile(nextFile);
    setError(null);
    onFileSelect(nextFile);
  }

  return (
    <div className="mb-6 rounded-xl border border-dashed border-black/15 bg-black/[0.02] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          className="hidden"
          disabled={disabled}
          onChange={(event) => {
            handleFileChange(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          <FileSpreadsheet className="h-4 w-4" />
          {label}
        </Button>
        {shownFile ? (
          <span className="text-sm text-black/70">{shownFile.name}</span>
        ) : null}
      </div>
      {hint ? <p className="mt-2 text-xs text-black/60">{hint}</p> : null}
      {error ? <p role="alert" className="mt-2 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
