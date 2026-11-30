/**
 * Somali strings: transparency namespace.
 *
 * TRANSLATION NEEDED: no Somali text yet, so these are the English strings
 * (../en/transparency.ts) until an approved translation arrives. Replace this
 * re-export with a full `Messages<typeof en>` object, as in ../am/giving.ts.
 */
import type { Messages } from "@/lib/i18n/messages";
import en from "../en/transparency";

const transparency: Messages<typeof en> = en;

export default transparency;
