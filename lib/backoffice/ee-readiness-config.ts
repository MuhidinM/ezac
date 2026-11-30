import type { SchemaField, ScoringSchema } from "@/lib/backoffice/scoring-config";
import { DEFAULT_CAPITAL_MAX_ETB } from "@/lib/backoffice/economic-empowerment";
import portal from "@/lib/i18n/dictionaries/en/portal";

/**
 * The Economic empowerment readiness rules: `ee_readiness`, a top-level key
 * of a scoring config next to `sections`, never scored (backend answer 7.4).
 *
 *   "ee_readiness": {
 *     "capital_max_etb": 500000,
 *     "ready":          {"willing_to_manage": 1, "capital_entered": 1, ...},
 *     "needs_training": {"willing_to_train": 1, "willing_to_manage": 0}
 *   }
 *
 * A fact set to 1 must hold for that result. Admins change the flags (0 or 1)
 * and the capital limit (above 0); they can't add or remove facts. Pure, so
 * it is unit-tested.
 */

export const EE_READINESS_KEY = "ee_readiness";

export type EeRuleGroup = "ready" | "needs_training";

export const EE_RULE_GROUPS: readonly EeRuleGroup[] = ["ready", "needs_training"];

export type EeFlag = 0 | 1;

export type EeReadinessRules = {
  capital_max_etb: number;
  ready: Record<string, EeFlag>;
  needs_training: Record<string, EeFlag>;
};

/** What the backend uses for a config without the block. */
export const DEFAULT_EE_READINESS: EeReadinessRules = {
  capital_max_etb: DEFAULT_CAPITAL_MAX_ETB,
  ready: { willing_to_manage: 1, capital_entered: 1, experience_or_idea: 1, willing_to_train: 0, has_workspace: 0 },
  needs_training: { willing_to_train: 1, willing_to_manage: 0 },
};

/** Whether a schema or error path belongs to the readiness rules, which the section designer leaves out. */
export function isEeReadinessPath(path: string) {
  return path === EE_READINESS_KEY || path.startsWith(`${EE_READINESS_KEY}.`);
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * The facts a group can set, in order: the schema's `ee_readiness.<group>.*`
 * fields when it lists them, else those stored in the config, else the defaults.
 */
export function eeGroupFacts(group: EeRuleGroup, config: Record<string, unknown>, schema?: ScoringSchema | null): string[] {
  const prefix = `${EE_READINESS_KEY}.${group}.`;
  const fromSchema = (schema?.fields ?? [])
    .filter((field) => field.path.startsWith(prefix))
    .map((field) => field.path.slice(prefix.length))
    .filter((fact) => fact && !fact.includes("."));
  if (fromSchema.length) return fromSchema;
  const stored = record(record(config[EE_READINESS_KEY])?.[group]);
  if (stored && Object.keys(stored).length) return Object.keys(stored);
  return Object.keys(DEFAULT_EE_READINESS[group]);
}

/** The rule text the schema gives a readiness setting, when it gives one. */
export function eeRuleText(schema: ScoringSchema | null | undefined, path: string): string | null {
  const field = schema?.fields.find((item) => item.path === path) as (SchemaField & Record<string, unknown>) | undefined;
  if (!field) return null;
  for (const key of ["rule", "description", "help", "hint"]) {
    const value = field[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

/**
 * The rules a config holds, filled from the defaults where it has none, so
 * the editor always shows every fact. Values are kept as stored (even a bad
 * flag), for eeReadinessProblems to point out.
 */
export function readEeReadiness(config: Record<string, unknown>, schema?: ScoringSchema | null): EeReadinessRules {
  const block = record(config[EE_READINESS_KEY]);
  const read = (group: EeRuleGroup) => {
    const stored = record(block?.[group]);
    const flags: Record<string, EeFlag> = {};
    for (const fact of eeGroupFacts(group, config, schema)) {
      const value = stored ? stored[fact] : DEFAULT_EE_READINESS[group][fact];
      flags[fact] = (typeof value === "number" ? value : 0) as EeFlag;
    }
    return flags;
  };
  const capital = block?.capital_max_etb;
  return {
    capital_max_etb: typeof capital === "number" ? capital : DEFAULT_EE_READINESS.capital_max_etb,
    ready: read("ready"),
    needs_training: read("needs_training"),
  };
}

/** Whether the config stores its own block (else the backend's defaults apply). */
export function hasEeReadiness(config: Record<string, unknown>) {
  return record(config[EE_READINESS_KEY]) !== null;
}

/**
 * The whole block with one change, written in full so a config that had none
 * doesn't end up with half a block. Other keys stored in the block are kept.
 */
export function withEeReadiness(
  config: Record<string, unknown>,
  change: { capital_max_etb: number } | { group: EeRuleGroup; fact: string; value: EeFlag },
  schema?: ScoringSchema | null,
): Record<string, unknown> {
  const current = readEeReadiness(config, schema);
  const stored = record(config[EE_READINESS_KEY]) ?? {};
  const next: Record<string, unknown> = { ...stored, ...current };
  if ("group" in change) next[change.group] = { ...current[change.group], [change.fact]: change.value };
  else next.capital_max_etb = change.capital_max_etb;
  return { ...config, [EE_READINESS_KEY]: next };
}

/** What the server would refuse: a flag that isn't 0 or 1, a capital limit that isn't above 0. */
export function eeReadinessProblems(
  rules: EeReadinessRules,
  factName: (fact: string) => string = (fact) => (portal.eeReadiness.facts as Readonly<Record<string, string>>)[fact] ?? fact,
): string[] {
  const problems: string[] = [];
  if (!(typeof rules.capital_max_etb === "number" && Number.isFinite(rules.capital_max_etb) && rules.capital_max_etb > 0)) {
    problems.push("Economic empowerment readiness: the capital limit must be above 0.");
  }
  for (const group of EE_RULE_GROUPS) {
    for (const [fact, value] of Object.entries(rules[group])) {
      if (value !== 0 && value !== 1) {
        problems.push(`Economic empowerment readiness: ${factName(fact)} must be on or off (1 or 0).`);
      }
    }
  }
  return problems;
}

/** The facts set to 1 in a group. */
export function requiredFacts(rules: EeReadinessRules, group: EeRuleGroup): string[] {
  return Object.entries(rules[group])
    .filter(([, value]) => value === 1)
    .map(([fact]) => fact);
}
