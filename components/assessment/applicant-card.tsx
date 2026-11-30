import { Pencil, TriangleAlert } from "lucide-react";

import { EeReadinessBadge } from "@/components/backoffice/status-badges";
import { HouseholdCode } from "@/components/beneficiary/household-code";
import { Button } from "@/components/ui/button";
import type { Assessment, AssessmentApplicant, EeReadiness } from "@/lib/api/backoffice-types";
import type { BeneficiaryDetail } from "@/lib/api/types";
import { labelFor } from "@/lib/backoffice/options";
import { formatDate } from "@/lib/backoffice/format";
import { usePortalT } from "@/lib/i18n/portal-client";

/**
 * The applicant with every section B field filled where we know it. The
 * assessment's `applicant` sends `sex` (not `gender`) and no location, so
 * those come from the beneficiary record, then from the assessment's own
 * location.
 */
export function applicantDetails(
  assessment: Assessment,
  beneficiary?: BeneficiaryDetail | null,
): AssessmentApplicant {
  const applicant = assessment.applicant ?? {};
  const info = assessment.assessmentInfo;
  return {
    ...applicant,
    gender: applicant.gender || applicant.sex || beneficiary?.gender || null,
    region: applicant.region || beneficiary?.region || info?.region || null,
    zone: applicant.zone || beneficiary?.zone || info?.zone || null,
    woreda: applicant.woreda || beneficiary?.woreda || info?.woreda || null,
    kebele: applicant.kebele || beneficiary?.kebele || info?.kebele || null,
    addressLine: applicant.addressLine || beneficiary?.addressLine || null,
  };
}

/** Section B, read-only at the top of every step. */
export function ApplicantCard({
  applicant,
  onEdit,
  missingCount = 0,
  readiness,
}: {
  applicant?: AssessmentApplicant | null;
  onEdit?: () => void;
  missingCount?: number;
  /** Economic empowerment readiness, once the backend has set it (at submit). */
  readiness?: { readiness: EeReadiness; reasons: string[] } | null;
}) {
  const { t: all, format, options } = usePortalT();
  const t = all.applicant;
  const a = applicant ?? {};
  const sex = a.gender || a.sex;
  const language =
    a.primaryLanguage === "other" ? a.primaryLanguageOther : a.primaryLanguage ? labelFor(options.primaryLanguage, a.primaryLanguage) : null;
  const age = a.dateOfBirth ? formatDate(a.dateOfBirth) : a.estimatedAge != null ? format(t.approxAge, { age: a.estimatedAge }) : null;
  const kebele = a.kebele ? (/^\d+$/.test(a.kebele) ? format(t.kebele, { number: a.kebele }) : a.kebele) : null;

  const items = [
    { label: t.bin, value: a.bin ? <HouseholdCode code={a.bin} /> : null },
    { label: t.phone, value: a.phone },
    {
      label: t.bankAccount,
      value: a.bankAccount?.accountNumber
        ? `${a.bankAccount.bankName ?? a.bankAccount.bankCode ?? ""} · ${a.bankAccount.accountNumber}`
        : null,
    },
    { label: t.sex, value: sex ? labelFor(options.sex, sex) : null },
    { label: t.born, value: age },
    { label: t.maritalStatus, value: a.maritalStatus ? labelFor(options.maritalStatus, a.maritalStatus) : null },
    { label: t.religion, value: a.religion },
    { label: t.language, value: language },
    { label: t.location, value: [kebele, a.woreda, a.zone, a.region].filter(Boolean).join(", ") || null },
  ];

  return (
    <section className="rounded-xl border border-black/[0.06] bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.06] px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="flex size-7 items-center justify-center rounded-md bg-brand text-xs font-semibold text-white">
            B
          </span>
          <div>
            <p className="text-sm font-semibold text-navy">{a.fullName ?? t.applicant}</p>
            <p className="text-xs text-black/60">{t.basicDetails}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {readiness ? <EeReadinessBadge readiness={readiness.readiness} reasons={readiness.reasons} /> : null}
          {missingCount > 0 ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
              <TriangleAlert className="size-3.5" />
              {format(t.missing, { count: missingCount })}
            </span>
          ) : null}
          {onEdit ? (
            <Button type="button" variant="ghost" size="sm" onClick={onEdit}>
              <Pencil />
              {t.edit}
            </Button>
          ) : null}
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-3 lg:grid-cols-5">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-xs font-medium text-black/60">{item.label}</dt>
            <dd className="truncate text-sm text-navy" title={typeof item.value === "string" ? item.value : undefined}>
              {item.value || "—"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
