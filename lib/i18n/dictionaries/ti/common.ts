/**
 * Tigrinya strings: common namespace.
 *
 * TRANSLATION NEEDED: no Tigrinya text yet, so these are the English strings
 * (../en/common.ts) until an approved translation arrives. Replace this
 * re-export with a full `Messages<typeof en>` object, as in ../am/giving.ts.
 */
import type { Messages } from "@/lib/i18n/messages";
import en from "../en/common";

const common: Messages<typeof en> = en;

export default common;
