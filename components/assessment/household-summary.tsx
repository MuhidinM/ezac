import { DetailList } from "@/components/dashboard/panel";
import type { AssessmentSections, HouseholdMember } from "@/lib/api/backoffice-types";
import { formatEtb } from "@/lib/backoffice/format";
import { HOUSEHOLD_COUNT_KEYS, HOUSEHOLD_COUNT_LABELS } from "@/lib/backoffice/household-counts";
import { RELATIONSHIP, SEX, labelFor } from "@/lib/backoffice/options";

/** Section D's counts, read-only. */
export function HouseholdCountsList({ household }: { household: AssessmentSections["household"] }) {
  const yesNo = household.femaleHeadedHousehold;
  return (
    <DetailList
      columns={4}
      items={[
        ...HOUSEHOLD_COUNT_KEYS.map((key) => ({ label: HOUSEHOLD_COUNT_LABELS[key], value: household[key] })),
        {
          label: HOUSEHOLD_COUNT_LABELS.membersMonthlyIncome,
          value: household.membersMonthlyIncome === null ? null : formatEtb(household.membersMonthlyIncome),
        },
        { label: "Female-headed household", value: yesNo === null ? null : yesNo ? "Yes" : "No" },
      ]}
    />
  );
}

/**
 * The member list of an assessment recorded before the counts form
 * (`source: "MEMBERS"`). Read-only: the form now asks for counts.
 */
export function LegacyMembersTable({ members }: { members: HouseholdMember[] }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-black/60">Members (recorded under the previous form)</p>
      <div className="overflow-x-auto rounded-lg border border-black/[0.06]">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-black/[0.015] text-left text-xs text-black/60">
            <tr>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Relationship</th>
              <th className="px-3 py-2 font-medium">Sex</th>
              <th className="px-3 py-2 font-medium">Age</th>
              <th className="px-3 py-2 font-medium">Occupation</th>
              <th className="px-3 py-2 text-right font-medium">Income</th>
              <th className="px-3 py-2 font-medium">Notes</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member, index) => (
              <tr key={index} className="border-t border-black/[0.04]">
                <td className="px-3 py-2 font-medium text-navy">{member.name || "—"}</td>
                <td className="px-3 py-2">{labelFor(RELATIONSHIP, member.relationship)}</td>
                <td className="px-3 py-2">{labelFor(SEX, member.sex)}</td>
                <td className="px-3 py-2 tabular-nums">{member.age ?? "—"}</td>
                <td className="px-3 py-2">{member.occupation || "—"}</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatEtb(member.monthlyIncome)}</td>
                <td className="px-3 py-2 text-xs text-black/60">
                  {[
                    member.hasDisability && "Disability",
                    member.chronicallyIll && "Chronically ill",
                    member.pregnantOrLactating && "Pregnant/lactating",
                    member.attendsSchool && "In school",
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
