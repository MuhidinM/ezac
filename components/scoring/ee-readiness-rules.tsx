import { Panel } from "@/components/dashboard/panel";

/** The config key RR 25.3 names for the readiness rules. */
const KEY = "ee_readiness";

/**
 * The Economic empowerment readiness rules in a scoring version (RR 25.3:
 * readiness is set at submit "from the ee_readiness rules of the scoring
 * config" and never changes the need score). The RR doesn't document their
 * shape yet, so they are shown as they are stored, read-only; saving a draft
 * keeps them unchanged. Nothing is shown when the version has none.
 */
export function EeReadinessRules({ config }: { config: Record<string, unknown> }) {
  const rules = config[KEY];
  if (rules === undefined || rules === null) return null;
  return (
    <Panel
      title="Economic empowerment readiness"
      description="The rules that set Ready, Needs training or Not suitable when an assessment is submitted. They don't change the need score. Shown as stored; they can't be edited here yet."
    >
      <pre className="max-h-80 overflow-auto rounded-lg bg-black/[0.03] p-4 font-mono text-xs leading-relaxed text-navy">
        {JSON.stringify(rules, null, 2)}
      </pre>
    </Panel>
  );
}
