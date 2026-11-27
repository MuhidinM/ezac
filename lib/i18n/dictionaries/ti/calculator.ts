/**
 * Tigrinya strings: calculator namespace.
 *
 * TRANSLATION NEEDED: no Tigrinya text yet, so these are the English strings
 * (../en/calculator.ts) until an approved translation arrives. Replace this
 * re-export with a full `Messages<typeof en>` object, as in ../am/giving.ts.
 */
import type { Messages } from "@/lib/i18n/messages";
import en from "../en/calculator";

const calculator: Messages<typeof en> = en;

export default calculator;
