/**
 * Afaan Oromoo strings for the staff portal.
 *
 * TRANSLATION NEEDED: no approved Afaan Oromoo text yet, so these are the English
 * strings (../en/portal.ts). Replace this re-export with a full
 * `Messages<typeof en>` object, or import a filled sheet with
 * `node scripts/i18n.mjs import` (README, "Translations").
 */
import type { Messages } from "@/lib/i18n/messages";
import en from "../en/portal";

const portal: Messages<typeof en> = en;

export default portal;
