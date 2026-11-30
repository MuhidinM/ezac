/**
 * Tigrinya strings: giving namespace.
 *
 * TRANSLATION NEEDED: no Tigrinya text yet, so these are the English strings
 * (../en/giving.ts) until an approved translation arrives. Replace this
 * re-export with a full `Messages<typeof en>` object, as in ../am/giving.ts.
 */
import type { Messages } from "@/lib/i18n/messages";
import en from "../en/giving";

const giving: Messages<typeof en> = en;

export default giving;
