import type { ReactNode } from "react";

import { HouseholdCountsList, LegacyMembersTable, legacyMembers } from "@/components/assessment/household-summary";
import { DetailList } from "@/components/dashboard/panel";
import { Badge } from "@/components/ui/badge";
import { EeReadinessDetail } from "@/components/backoffice/status-badges";
import type { Assessment, EconomicEmpowerment } from "@/lib/api/backoffice-types";
import { draftFromAssessment, eeReadinessOf } from "@/lib/backoffice/assessment-steps";
import { formatDate, formatEtb } from "@/lib/backoffice/format";
import { roundCoordinate, sharedMapLink } from "@/lib/backoffice/gps";
import {
  ASNAF,
  ASSETS,
  COOKING_FUEL,
  DEBT_PURPOSES,
  EE_ACTIVITY_TYPE,
  EE_PREFERRED_MODE,
  EE_SUPPORT_NEEDED,
  ELECTRICITY_SOURCE,
  FLOOR_TYPE,
  MEALS_PER_DAY,
  NON_ATTENDANCE_REASONS,
  ROOF_TYPE,
  SCHOOL_ATTENDANCE,
  TENURE,
  TOILET_TYPE,
  VERIFIED_DOCUMENTS,
  VULNERABILITIES,
  WALL_TYPE,
  WATER_SOURCE,
  labelFor,
  type Option,
} from "@/lib/backoffice/options";

function yesNo(value: boolean | null | undefined) {
  if (value === null || value === undefined) return null;
  return value ? "Yes" : "No";
}

function list(options: Option[], values: string[] | null | undefined) {
  if (!values || values.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {values.map((value) => (
        <Badge key={value} tone="neutral">
          {labelFor(options, value)}
        </Badge>
      ))}
    </span>
  );
}

function withOther(options: Option[], value: string | null, other: string | null) {
  if (!value) return null;
  return value.toLowerCase() === "other" && other ? `Other: ${other}` : labelFor(options, value);
}

function Block({ letter, title, children }: { letter: string; title: string; children: ReactNode }) {
  return (
    <section className="border-b border-black/[0.06] px-5 py-5 last:border-0">
      <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-navy">
        <span className="flex size-6 items-center justify-center rounded bg-black/[0.05] text-xs text-black/60">
          {letter}
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}

/** Every section of an assessment, read-only. */
export function AssessmentSummary({ assessment }: { assessment: Assessment }) {
  const d = draftFromAssessment(assessment);
  const totals = assessment.totals ?? {};
  const members = legacyMembers(assessment.household);

  return (
    <div>
      <Block letter="A" title="Assessment information">
        <DetailList
          columns={4}
          items={[
            { label: "Assessment date", value: formatDate(d.assessmentInfo.assessmentDate) },
            { label: "Branch", value: assessment.assessmentInfo?.branchName },
            { label: "Officer", value: assessment.assessmentInfo?.officerName },
            { label: "Supervisor", value: assessment.assessmentInfo?.supervisorName },
          ]}
        />
      </Block>

      <Block letter="C" title="Asnaf">
        <DetailList
          columns={2}
          items={[
            { label: "Categories", value: list(ASNAF, d.asnaf.categories) },
            ...(d.asnaf.otherText ? [{ label: "Other", value: d.asnaf.otherText }] : []),
          ]}
        />
      </Block>

      <Block letter="D" title="Household">
        <div className="space-y-4">
          <HouseholdCountsList household={d.household} />
          {members ? <LegacyMembersTable members={members} /> : null}
        </div>
      </Block>

      <Block letter="E–G" title="Income, expenditure and assets">
        <DetailList
          columns={4}
          items={[
            { label: "Total monthly income", value: formatEtb(totals.totalMonthlyIncome) },
            { label: "Total monthly expenditure", value: formatEtb(totals.totalMonthlyExpenditure) },
            { label: "Members' income", value: formatEtb(totals.membersMonthlyIncome) },
            { label: "Asset value", value: formatEtb(d.assets.estimatedTotalValue) },
            { label: "Assets owned", value: list(ASSETS, d.assets.owned) },
            ...(d.income.otherText ? [{ label: "Other income", value: d.income.otherText }] : []),
            ...(d.expenditure.otherText ? [{ label: "Other spending", value: d.expenditure.otherText }] : []),
            ...(d.assets.otherText ? [{ label: "Other assets", value: d.assets.otherText }] : []),
          ]}
        />
      </Block>

      <Block letter="H" title="Housing">
        <DetailList
          columns={4}
          items={[
            { label: "Tenure", value: d.housing.tenure ? labelFor(TENURE, d.housing.tenure) : null },
            { label: "Rooms", value: d.housing.rooms },
            { label: "Roof", value: withOther(ROOF_TYPE, d.housing.roofType, d.housing.roofOtherText) },
            { label: "Walls", value: withOther(WALL_TYPE, d.housing.wallType, d.housing.wallOtherText) },
            { label: "Floor", value: d.housing.floorType ? labelFor(FLOOR_TYPE, d.housing.floorType) : null },
            { label: "Water", value: withOther(WATER_SOURCE, d.housing.waterSource, d.housing.waterOtherText) },
            { label: "Toilet", value: d.housing.toiletType ? labelFor(TOILET_TYPE, d.housing.toiletType) : null },
            {
              label: "Electricity",
              value: d.housing.electricitySource ? labelFor(ELECTRICITY_SOURCE, d.housing.electricitySource) : null,
            },
            {
              label: "Cooking fuel",
              value: withOther(COOKING_FUEL, d.housing.cookingFuel, d.housing.cookingFuelOtherText),
            },
          ]}
        />
      </Block>

      <Block letter="I–K" title="Food, health and education">
        <DetailList
          columns={4}
          items={[
            {
              label: "Meals per day",
              value: d.foodSecurity.mealsPerDay ? labelFor(MEALS_PER_DAY, d.foodSecurity.mealsPerDay) : null,
            },
            { label: "Food shortage last month", value: yesNo(d.foodSecurity.foodShortageLastMonth) },
            { label: "Skipped meals", value: yesNo(d.foodSecurity.skippedMeals) },
            { label: "Food assistance", value: yesNo(d.foodSecurity.receivedFoodAssistance) },
            { label: "Chronic illness", value: yesNo(d.health.chronicIllness) ?? "Auto" },
            { label: "Disability", value: yesNo(d.health.disability) ?? "Auto" },
            { label: "Medical costs unaffordable", value: yesNo(d.health.medicalExpensesUnaffordable) },
            { label: "Health insurance", value: yesNo(d.health.hasHealthInsurance) },
            {
              label: "School attendance",
              value: d.education.childrenSchoolAttendance
                ? labelFor(SCHOOL_ATTENDANCE, d.education.childrenSchoolAttendance)
                : null,
            },
            { label: "Non-attendance reasons", value: list(NON_ATTENDANCE_REASONS, d.education.nonAttendanceReasons) },
          ]}
        />
      </Block>

      <Block letter="L–N" title="Debt, vulnerability and support">
        <DetailList
          columns={4}
          items={[
            { label: "Outstanding debt", value: formatEtb(d.debt.outstandingDebt) },
            { label: "Debt purposes", value: list(DEBT_PURPOSES, d.debt.purposes) },
            { label: "Vulnerabilities", value: list(VULNERABILITIES, d.vulnerability.vulnerabilities) },
            {
              label: "Support received",
              value:
                [
                  d.socialSupport.government && "Government",
                  d.socialSupport.ngo && "NGO",
                  d.socialSupport.family && "Family",
                  d.socialSupport.mosqueCommunity && "Mosque / community",
                ]
                  .filter(Boolean)
                  .join(", ") || "None",
            },
          ]}
        />
      </Block>

      <Block letter="O–P" title="Observation and verification">
        <DetailList
          columns={2}
          items={[
            { label: "Housing condition", value: d.observation.housingCondition },
            { label: "Cleanliness", value: d.observation.cleanliness },
            { label: "Visible assets", value: d.observation.visibleAssets },
            { label: "General remarks", value: d.observation.general },
            { label: "Documents verified", value: list(VERIFIED_DOCUMENTS, d.verification.documentsVerified) },
            {
              label: "Visit",
              value: d.verification.emergencyProcedure
                ? `Emergency procedure: ${d.verification.emergencyReason ?? "—"}`
                : `Home visit ${yesNo(d.verification.homeVisitDone) === "Yes" ? "done" : "not done"} · community verification ${yesNo(d.verification.communityVerificationDone) === "Yes" ? "done" : "not done"}`,
            },
            {
              label: "GPS",
              value: d.verification.gpsRecorded && d.verification.gpsLat != null
                ? (
                    <span>
                      <span className="tabular-nums">
                        {roundCoordinate(d.verification.gpsLat)}, {roundCoordinate(d.verification.gpsLng)}
                      </span>
                      {sharedMapLink(d.verification.gpsLat, d.verification.gpsLng) ? (
                        <>
                          {" · "}
                          {/* Only the area (about 11 m) leaves the portal, never the exact point. */}
                          <a
                            className="text-brand hover:underline"
                            href={sharedMapLink(d.verification.gpsLat, d.verification.gpsLng)!}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Show the area on OpenStreetMap
                            <span className="sr-only"> (opens another site)</span>
                          </a>
                        </>
                      ) : null}
                    </span>
                  )
                : "Not recorded",
            },
            {
              label: "Photos",
              value: d.verification.photosTaken
                ? `Taken${d.verification.photoConsent ? " with consent" : ""}`
                : "Not taken",
            },
          ]}
        />
      </Block>

      <Block letter="Q" title="Economic empowerment">
        <EmpowermentAnswers assessment={assessment} ee={d.economicEmpowerment} />
      </Block>
    </div>
  );
}

/** Section Q, with the readiness the backend set at submit. */
function EmpowermentAnswers({ assessment, ee }: { assessment: Assessment; ee: EconomicEmpowerment }) {
  const readiness = eeReadinessOf(assessment);
  const answers =
    ee.interested === true
      ? [
          { label: "Activity", value: withOther(EE_ACTIVITY_TYPE, ee.activityType, ee.activityTypeOther) },
          { label: "Has a business now", value: yesNo(ee.hasCurrentBusiness) },
          { label: "Business or work experience", value: yesNo(ee.hasExperience) },
          { label: "Skills", value: ee.skills },
          {
            label: "Business idea",
            value: ee.hasBusinessIdea ? ee.businessIdea || "Yes" : yesNo(ee.hasBusinessIdea),
          },
          { label: "Has a workspace", value: yesNo(ee.hasWorkspace) },
          { label: "Willing to train", value: yesNo(ee.willingToTrain) },
          { label: "Capital required", value: ee.capitalRequiredEtb === null ? null : formatEtb(ee.capitalRequiredEtb) },
          { label: "Willing and able to manage", value: yesNo(ee.willingToManage) },
          { label: "Individual or group", value: ee.preferredMode ? labelFor(EE_PREFERRED_MODE, ee.preferredMode) : null },
          { label: "Support needed", value: list(EE_SUPPORT_NEEDED, ee.supportNeeded) },
          ...(ee.supportNeededOther ? [{ label: "Other support", value: ee.supportNeededOther }] : []),
        ]
      : [];

  return (
    <div className="space-y-4">
      {readiness ? <EeReadinessDetail readiness={readiness.readiness} reasons={readiness.reasons} /> : null}
      <DetailList
        columns={4}
        items={[
          {
            label: "Interested",
            value: ee.interested === null ? "Not answered" : ee.interested ? "Yes" : "No",
          },
          ...answers,
        ]}
      />
    </div>
  );
}
