import type { AssessmentDocument } from "@/lib/api/backoffice-types";
import portal from "@/lib/i18n/dictionaries/en/portal";
import { format } from "@/lib/i18n/messages";

type DocumentTexts = typeof portal.documents;

/** What beneficiary-service accepts for assessment documents (checked from the file bytes). */
export const DOCUMENT_TYPES_ACCEPTED = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
/** At most this many documents of one type, and in total, per assessment (409 above). */
export const DOCUMENT_MAX_PER_TYPE = 10;
export const DOCUMENT_MAX_TOTAL = 40;

/** Why this file can't be uploaded, or null. */
export function documentFileProblem(file: Pick<File, "type" | "size">, texts: DocumentTexts = portal.documents): string | null {
  if (!DOCUMENT_TYPES_ACCEPTED.includes(file.type)) return texts.wrongType;
  if (file.size > DOCUMENT_MAX_BYTES) return texts.tooLarge;
  return null;
}

/** Why no more documents of this type can be added, or null. */
export function documentLimitProblem(
  documents: readonly Pick<AssessmentDocument, "documentType">[],
  documentType: string,
  typeLabel: string,
  texts: DocumentTexts = portal.documents,
): string | null {
  if (documents.length >= DOCUMENT_MAX_TOTAL) return format(texts.tooMany, { max: DOCUMENT_MAX_TOTAL });
  const sameType = documents.filter((document) => document.documentType === documentType).length;
  if (sameType >= DOCUMENT_MAX_PER_TYPE) {
    return format(texts.tooManyOfType, { max: DOCUMENT_MAX_PER_TYPE, type: typeLabel.toLowerCase() });
  }
  return null;
}
