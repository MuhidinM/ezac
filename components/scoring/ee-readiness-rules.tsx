"use client";

import { Check, Minus } from "lucide-react";

import { FormField } from "@/components/dashboard/form-field";
import { Panel } from "@/components/dashboard/panel";
import { Input } from "@/components/ui/input";
import {
  EE_READINESS_KEY,
  EE_RULE_GROUPS,
  type EeRuleGroup,
  eeRuleText,
  hasEeReadiness,
  readEeReadiness,
  withEeReadiness,
} from "@/lib/backoffice/ee-readiness-config";
import { formatEtb } from "@/lib/backoffice/format";
import type { ScoringSchema } from "@/lib/backoffice/scoring-config";
import { usePortalT } from "@/lib/i18n/portal-client";

const GROUPS: Record<EeRuleGroup, { title: string; description: string }> = {
  ready: {
    title: "Ready",
    description: "An interested household is Ready when every ticked fact holds.",
  },
  needs_training: {
    title: "Needs training",
    description: "Otherwise it Needs training when every ticked fact here holds; if not, it is Not suitable.",
  },
};

function toNumber(raw: string): number {
  return raw.trim() === "" ? Number.NaN : Number(raw);
}

/**
 * The Economic empowerment readiness rules of a scoring version (`ee_readiness`,
 * backend answer 7.4). They set Ready, Needs training or Not suitable at
 * submit and never change the need score. With `onChange` the flags (each
 * fact on or off) and the capital limit can be edited; facts can't be added
 * or removed. A config without the block shows the backend's defaults.
 */
export function EeReadinessRules({
  config,
  schema,
  onChange,
}: {
  config: Record<string, unknown>;
  schema?: ScoringSchema | null;
  onChange?: (next: Record<string, unknown>) => void;
}) {
  const { t } = usePortalT();
  const facts: Readonly<Record<string, string>> = t.eeReadiness.facts;
  const rules = readEeReadiness(config, schema);
  const editable = !!onChange;
  const factLabel = (fact: string) => facts[fact] ?? fact.replaceAll("_", " ");
  const capitalPath = `${EE_READINESS_KEY}.capital_max_etb`;
  const capital = rules.capital_max_etb;
  const capitalProblem = !(Number.isFinite(capital) && capital > 0) ? "Enter an amount above 0." : undefined;

  return (
    <Panel
      title="Economic empowerment readiness"
      description={`Sets Ready, Needs training or Not suitable when an interested household's assessment is submitted. It never changes the need score.${
        hasEeReadiness(config) ? "" : " This version has no rules of its own, so the defaults apply."
      }`}
    >
      <div className="space-y-6">
        <div className="grid gap-6 md:grid-cols-2">
          {EE_RULE_GROUPS.map((group) => (
            <fieldset key={group} className="space-y-2">
              <legend className="text-sm font-semibold text-navy">{GROUPS[group].title}</legend>
              <p className="text-xs text-black/60">{GROUPS[group].description}</p>
              <ul className="divide-y divide-black/[0.06] rounded-lg border border-black/[0.08]">
                {Object.entries(rules[group]).map(([fact, value]) => {
                  const id = `ee-${group}-${fact}`;
                  const rule = eeRuleText(schema, `${EE_READINESS_KEY}.${group}.${fact}`);
                  const on = value === 1;
                  return (
                    <li key={fact} className="flex items-start gap-3 px-3 py-2.5">
                      {editable ? (
                        <input
                          id={id}
                          type="checkbox"
                          checked={on}
                          onChange={(event) =>
                            onChange?.(withEeReadiness(config, { group, fact, value: event.target.checked ? 1 : 0 }, schema))
                          }
                          className="mt-0.5 size-4 accent-brand"
                        />
                      ) : on ? (
                        <Check aria-label="Needed" className="mt-0.5 size-4 text-brand" />
                      ) : (
                        <Minus aria-label="Not needed" className="mt-0.5 size-4 text-black/30" />
                      )}
                      <label htmlFor={editable ? id : undefined} className="min-w-0 text-sm">
                        <span className={on ? "font-medium text-navy" : "text-black/65"}>{factLabel(fact)}</span>
                        {value !== 0 && value !== 1 ? (
                          <span className="block text-xs text-rose-700">Stored as {String(value)}; must be on or off.</span>
                        ) : null}
                        {rule ? <span className="block text-xs text-black/60">{rule}</span> : null}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ))}
        </div>

        <div className="max-w-xs">
          {editable ? (
            <FormField
              label="Most capital an officer can enter"
              htmlFor="ee-capital-max"
              error={capitalProblem}
              hint={eeRuleText(schema, capitalPath) ?? "Assessments with more capital required are refused."}
            >
              <div className="relative">
                <Input
                  id="ee-capital-max"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={1}
                  value={Number.isFinite(capital) ? capital : ""}
                  aria-invalid={!!capitalProblem || undefined}
                  onChange={(event) =>
                    onChange?.(withEeReadiness(config, { capital_max_etb: toNumber(event.target.value) }, schema))
                  }
                  className="bg-white pe-12 tabular-nums"
                />
                <span className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-xs text-black/60">ETB</span>
              </div>
            </FormField>
          ) : (
            <p className="text-sm text-black/65">
              Most capital an officer can enter: <span className="font-medium text-navy">{formatEtb(capital)}</span>
            </p>
          )}
        </div>
      </div>
    </Panel>
  );
}
