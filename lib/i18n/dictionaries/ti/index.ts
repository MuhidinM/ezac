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
 * The Tigrinya dictionary. TRANSLATION NEEDED: every namespace is still the
 * English text (see each file), so a Tigrinya page reads in English until
 * approved translations arrive. Import a filled sheet with
 * scripts/i18n.mjs import (README, "Translations").
 */
const ti: Dictionary = { common, home, calculator, about, giving, transparency, account, portal };

export default ti;
