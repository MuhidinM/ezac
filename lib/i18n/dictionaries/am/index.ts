import type { Dictionary } from "../en";
import about from "./about";
import account from "./account";
import calculator from "./calculator";
import common from "./common";
import giving from "./giving";
import home from "./home";
import portal from "./portal";
import transparency from "./transparency";

/**
 * The Amharic dictionary. Each namespace is typed against the English source
 * (Messages<typeof en>), so a missing or extra key fails the type-check.
 * These are machine-assisted drafts: native review notes are in
 * docs/translation-review/am-*.md (git-ignored).
 */
const am: Dictionary = { common, home, calculator, about, giving, transparency, account, portal };

export default am;
