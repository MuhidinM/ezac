/**
 * Afaan Oromoo strings for donor accounts.
 *
 * TRANSLATION NEEDED: no Afaan Oromoo text yet, so these are the English
 * strings (../en/account.ts) until an approved translation arrives. Replace
 * this re-export with a full `Messages<typeof en>` object, as in ./giving.ts.
 */
import type { Messages } from "@/lib/i18n/messages";
import en from "../en/account";

const account: Messages<typeof en> = en;

export default account;
