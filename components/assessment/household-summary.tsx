import { DetailList } from "@/components/dashboard/panel";
import type { AssessmentSections, HouseholdMember } from "@/lib/api/backoffice-types";
import { formatEtb } from "@/lib/backoffice/format";
import { HOUSEHOLD_COUNT_KEYS } from "@/lib/backoffice/household-counts";
import { labelFor } from "@/lib/backoffice/options";
import { usePortalT } from "@/lib/i18n/portal-client";

/** Section D's counts, read-only. */
export function HouseholdCountsList({ household }: { household: AssessmentSections["household"] }) {
  const yesNo = household.femaleHeadedHousehold;
  const { t } = usePortalT();
  const labels = t.householdCounts;
  return (
    <DetailList
      columns={4}
      items={[
        ...HOUSEHOLD_COUNT_KEYS.map((key) => ({ label: labels[key], value: household[key] })),
        {
          label: labels.membersMonthlyIncome,
          value: household.membersMonthlyIncome === null ? null : formatEtb(household.membersMonthlyIncome),
        },
        { label: t.household.femaleHeaded, value: yesNo === null ? null : yesNo ? t.form.yes : t.form.no },
      ]}
    />
  );
}

/**
 * The member list of an assessment recorded before the counts form
 * (`source: "MEMBERS"`). Read-only: the form now asks for counts.
 */
export function LegacyMembersTable({ members }: { members: HouseholdMember[] }) {
  const { t: all, options } = usePortalT();
  const t = all.household.members;
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-black/60">{t.caption}</p>
      <div className="overflow-x-auto rounded-lg border border-black/[0.06]">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-black/[0.015] text-start text-xs text-black/60">
            <tr>
              <th className="px-3 py-2 text-start font-medium">{t.name}</th>
              <th className="px-3 py-2 text-start font-medium">{t.relationship}</th>
              <th className="px-3 py-2 text-start font-medium">{t.sex}</th>
              <th className="px-3 py-2 text-start font-medium">{t.age}</th>
              <th className="px-3 py-2 text-start font-medium">{t.occupation}</th>
              <th className="px-3 py-2 text-end font-medium">{t.income}</th>
              <th className="px-3 py-2 text-start font-medium">{t.notes}</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member, index) => (
              <tr key={index} className="border-t border-black/[0.04]">
                <td className="px-3 py-2 font-medium text-navy">{member.name || "—"}</td>
                <td className="px-3 py-2">{labelFor(options.relationship, member.relationship)}</td>
                <td className="px-3 py-2">{labelFor(options.sex, member.sex)}</td>
                <td className="px-3 py-2 tabular-nums">{member.age ?? "—"}</td>
                <td className="px-3 py-2">{member.occupation || "—"}</td>
                <td className="px-3 py-2 text-end tabular-nums">{formatEtb(member.monthlyIncome)}</td>
                <td className="px-3 py-2 text-xs text-black/60">
                  {[
                    member.hasDisability && t.disability,
                    member.chronicallyIll && t.chronicallyIll,
                    member.pregnantOrLactating && t.pregnantLactating,
                    member.attendsSchool && t.inSchool,
                  ]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The old member list of a MEMBERS record, or null. */
export function legacyMembers(household: { source?: string | null; members?: HouseholdMember[] | null } | null | undefined) {
  const members = household?.members;
  return household?.source !== "COUNTS" && Array.isArray(members) && members.length > 0 ? members : null;
}
