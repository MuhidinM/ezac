import { ApiError, type FieldError, errorMessage } from "@/lib/api/errors";
import en from "@/lib/i18n/dictionaries/en/portal";
import { format } from "@/lib/i18n/messages";

/**
 * Server errors in the user's language. The backend sends a machine-readable
 * `code` on errors and on field errors, with `params` on request-format
 * checks (RR 25.6, §22.2); every server `message` is English (answer 6.3).
 * The portal dictionary (`errors`) has a text per code.
 *
 * A code's text is used only once it is translated, i.e. differs from the
 * English source: the server's own English message is often more specific
 * ("Access denied: only BRANCH may…"), so English users, and languages whose
 * texts are still English copies, keep seeing it. Without a usable text the
 * server's message shows, then the caller's fallback.
 */
export type ErrorTexts = {
  readonly offline: string;
  readonly codes: Readonly<Record<string, string>>;
  readonly fields: Readonly<Record<string, string>>;
};

const ENGLISH: ErrorTexts = en.errors;

/** The text for `key`, or null while it is missing or still the English source. */
function translated(texts: Readonly<Record<string, string>>, english: Readonly<Record<string, string>>, key: string) {
  const text = Object.prototype.hasOwnProperty.call(texts, key) ? texts[key]?.trim() : "";
  if (!text || text === english[key]) return null;
  return text;
}

/** What to show for a failed request: the code's text, else the server's message, else `fallback`. */
export function errorText(error: unknown, texts: ErrorTexts, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      const offline = texts.offline.trim();
      if (offline && offline !== ENGLISH.offline) return offline;
    }
    const byCode = error.code ? translated(texts.codes, ENGLISH.codes, error.code) : null;
    return byCode ?? (error.message.trim() || fallback);
  }
  return errorMessage(error, fallback);
}

/**
 * One field error in words, by the backend's code (RR 25.6, answer 6.2): the
 * code's text with its params filled in ("Enter between 1 and 50
 * characters"). When the params don't fill that text, a `CODE:param` variant
 * that they do fill is used ("OUT_OF_RANGE:min"). Server messages are always
 * English (answer 6.3), so the server's message is kept only when there is
 * no translated text that fits.
 */
export function fieldErrorText(error: Pick<FieldError, "message" | "code" | "params">, texts: ErrorTexts): string {
  if (!error.code) return error.message;
  const code = error.code;
  const keys = [code, ...Object.keys(texts.fields).filter((key) => key.startsWith(`${code}:`))];
  for (const key of keys) {
    const template = translated(texts.fields, ENGLISH.fields, key);
    if (!template) continue;
    const text = format(template, error.params ?? {});
    if (!/\{\w+\}/.test(text)) return text;
  }
  return error.message;
}

/** A warning (e.g. MEMBER_INCOME_MISMATCH) in words, on the same terms as errorText. */
export function warningText(
  warning: { code: string; message: string },
  texts: Readonly<Record<string, string>>,
  english: Readonly<Record<string, string>> = en.review.warnings,
): string {
  return translated(texts, english, warning.code) ?? warning.message;
}
