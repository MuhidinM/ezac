/**
 * Types for the means-testing back office (beneficiary-service v1):
 * field officers, assessments, scoring and duplicate review.
 * Ids are strings; money is ETB per month.
 */

import type { BeneficiaryType } from "@/lib/api/types";

// ---- Field officers ---------------------------------------------------------

export type StaffAssignment = {
  id: string;
  branchId?: string | null;
  branchName?: string | null;
  region?: string | null;
  active: boolean;
  createdAt?: string | null;
  deactivatedAt?: string | null;
};

export type FieldOfficer = {
  id: string;
  fullName: string;
  phone: string | null;
  email: string | null;
  username?: string | null;
  /** Sign-in account id; matches an assessment's `assessmentOfficerSub`. */
  keycloakSub?: string | null;
  active: boolean;
  assignments: StaffAssignment[];
  createdAt?: string | null;
  /** DRAFT + RETURNED assessments. */
  openAssessments?: number | null;
  submittedThisMonth?: number | null;
};

/** One-time credentials from a password reset. */
export type PasswordResetResponse = {
  username?: string | null;
  initialPassword: string;
  passwordChangeRequired: boolean;
};

// ---- Staff "me" ---------------------------------------------------------------

export type StaffBranchOption = {
  id: string;
  name: string;
  region?: string | null;
  zone?: string | null;
  woreda?: string | null;
  active: boolean;
  codeStats?: { available: number } | null;
};

export type StaffMe = {
  sub: string;
  roles: string[];
  fieldOfficer?: Omit<FieldOfficer, "assignments"> | null;
  branch?: StaffBranchOption | null;
  assignments?: StaffAssignment[];
  /** Branches the caller can register beneficiaries into. */
  branches: StaffBranchOption[];
};

// ---- Lifecycle ----------------------------------------------------------------

export type LifecycleAction = "INACTIVE" | "GRADUATED" | "EXITED" | "REINSTATED";

export type LifecycleHistory = {
  lifecycleStatus: LifecycleStatus;
  history: {
    fromStatus: string | null;
    toStatus: string;
    reason: string | null;
    changedBy?: string | null;
    changedByName?: string | null;
    changedAt: string;
  }[];
};

export type CreateFieldOfficerBody = {
  fullName: string;
  phone: string;
  email: string;
  /** Officers work in exactly one branch. */
  branchId: string;
};

export type CreateFieldOfficerResponse = {
  officer: FieldOfficer;
  username: string;
  initialPassword: string;
  passwordChangeRequired: boolean;
};

// ---- Beneficiary lifecycle, risk and duplicates -----------------------------

export type LifecycleStatus =
  | "PENDING_ASSESSMENT"
  | "UNDER_ASSESSMENT"
  | "ASSESSED"
  | "ACTIVE"
  | "INACTIVE"
  | "GRADUATED"
  | "EXITED";

export type RiskCategory = "HIGH" | "MEDIUM" | "LOW";

export type DuplicateStatus =
  | "NONE"
  | "POTENTIAL"
  | "CONFIRMED_DISTINCT"
  | "CONFIRMED_DUPLICATE";

/**
 * The branch supervisor's review is the final decision (no committee step);
 * approved households are then pooled for disbursement by ADMIN.
 */
export type AssessmentStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "RETURNED"
  | "APPROVED"
  | "REJECTED"
  | "DEFERRED"
  | "CANCELLED";

export type BankAccount = {
  bankCode: string | null;
  bankName: string | null;
  accountNumber: string | null;
  accountHolderName: string | null;
};

/** On APPROVED assessments only; absent before the branch approves. */
/** DISBURSED: paid out; the household left the pool and must be pooled again to be paid again. */
export type PoolStatus = "AWAITING_POOL" | "POOLED" | "DECLINED" | "REMOVED" | "DISBURSED";

export type WhitelistEffect = "PRIORITY" | "FAST_TRACK";

export type AssessmentPool = {
  status: PoolStatus;
  changedBy?: string | null;
  changedByName?: string | null;
  changedAt?: string | null;
  reason?: string | null;
};

export type DuplicateCandidate = {
  id: string;
  fullName: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  woreda?: string | null;
  kebele?: string | null;
  branchName?: string | null;
  createdAt?: string | null;
  duplicateStatus?: DuplicateStatus | null;
};

export type DuplicateReview = {
  duplicateStatus: DuplicateStatus;
  reasons: ("bank_account" | "phone" | "name_dob" | string)[];
  candidates: DuplicateCandidate[];
};

export type DuplicateResolution = "CONFIRMED_DISTINCT" | "CONFIRMED_DUPLICATE";

// ---- Assessments ------------------------------------------------------------

export type OfficerRecommendation = "approve" | "conditional_approval" | "defer" | "reject";

export type BranchDecision = "APPROVED" | "REJECTED" | "DEFERRED";

/** A household member of an assessment recorded before the counts form (`source: "MEMBERS"`). */
export type HouseholdMember = {
  name: string | null;
  sex: "male" | "female" | null;
  age: number | null;
  relationship: string | null;
  occupation: string | null;
  monthlyIncome: number | null;
  hasDisability: boolean | null;
  chronicallyIll: boolean | null;
  pregnantOrLactating: boolean | null;
  attendsSchool: boolean | null;
};

/** Backend-derived counts; keys are shown generically. */
export type HouseholdSummary = Record<string, number | boolean | null>;

/**
 * Section D as counts (RR 25.2). Bands as scored: children 0–17, working age
 * 18–59, older persons 60+; school age 7–18.
 */
export type HouseholdCounts = {
  totalMembers: number | null;
  childrenCount: number | null;
  workingAgeCount: number | null;
  olderPersonsCount: number | null;
  schoolAgeChildrenCount: number | null;
  childrenUnder5Count: number | null;
  schoolAgeInSchoolCount: number | null;
  earnersCount: number | null;
  disabledCount: number | null;
  chronicallyIllCount: number | null;
  pregnantLactatingCount: number | null;
  membersMonthlyIncome: number | null;
};

/** COUNTS: entered as counts; MEMBERS: a member list from before the counts form (or an older app). */
export type HouseholdSource = "COUNTS" | "MEMBERS";

/** Section D as the detail endpoint returns it. */
export type HouseholdRecord = Partial<AssessmentSections["household"]> & {
  summary?: HouseholdSummary | null;
  source?: HouseholdSource | null;
  /** MEMBERS records only; read-only. */
  members?: HouseholdMember[] | null;
};

/** Section Q, Economic empowerment (RR 25.3). Q1 (`interested`) = No leaves the rest empty. */
export type EconomicEmpowerment = {
  interested: boolean | null;
  activityType: string | null;
  activityTypeOther: string | null;
  hasCurrentBusiness: boolean | null;
  hasExperience: boolean | null;
  skills: string | null;
  hasBusinessIdea: boolean | null;
  businessIdea: string | null;
  hasWorkspace: boolean | null;
  willingToTrain: boolean | null;
  capitalRequiredEtb: number | null;
  willingToManage: boolean | null;
  preferredMode: string | null;
  supportNeeded: string[];
  supportNeededOther: string | null;
};

/** Set at submit from the scoring config's ee_readiness rules; never changes the need score. */
export type EeReadiness = "READY" | "NEEDS_TRAINING" | "NOT_SUITABLE" | "NOT_INTERESTED";

/**
 * A readiness reason code (7.3): NOT_INTERESTED, a fact met such as
 * WILLING_TO_MANAGE, or MISSING_<FACT> for what READY lacked.
 */
export type EeReadinessReason = string;

export type AssessmentSections = {
  assessmentInfo: { assessmentDate: string | null };
  asnaf: { categories: string[]; otherText: string | null };
  household: HouseholdCounts & { femaleHeadedHousehold: boolean | null };
  income: {
    salary: number | null;
    selfEmployment: number | null;
    agriculture: number | null;
    livestock: number | null;
    smallBusiness: number | null;
    casualLabour: number | null;
    remittances: number | null;
    pension: number | null;
    other: number | null;
    otherText: string | null;
  };
  expenditure: {
    food: number | null;
    rent: number | null;
    utilities: number | null;
    education: number | null;
    medical: number | null;
    transportation: number | null;
    clothing: number | null;
    debtRepayment: number | null;
    other: number | null;
    otherText: string | null;
  };
  assets: { owned: string[]; otherText: string | null; estimatedTotalValue: number | null };
  housing: {
    tenure: string | null;
    roofType: string | null;
    roofOtherText: string | null;
    wallType: string | null;
    wallOtherText: string | null;
    floorType: string | null;
    rooms: number | null;
    waterSource: string | null;
    waterOtherText: string | null;
    toiletType: string | null;
    electricitySource: string | null;
    cookingFuel: string | null;
    cookingFuelOtherText: string | null;
  };
  foodSecurity: {
    mealsPerDay: string | null;
    foodShortageLastMonth: boolean | null;
    skippedMeals: boolean | null;
    receivedFoodAssistance: boolean | null;
  };
  health: {
    chronicIllness: boolean | null;
    disability: boolean | null;
    medicalExpensesUnaffordable: boolean | null;
    hasHealthInsurance: boolean | null;
  };
  education: { childrenSchoolAttendance: string | null; nonAttendanceReasons: string[] };
  debt: { outstandingDebt: number | null; purposes: string[] };
  vulnerability: { vulnerabilities: string[] };
  socialSupport: {
    government: boolean | null;
    ngo: boolean | null;
    family: boolean | null;
    mosqueCommunity: boolean | null;
  };
  observation: {
    housingCondition: string | null;
    cleanliness: string | null;
    visibleAssets: string | null;
    general: string | null;
  };
  verification: {
    documentsVerified: string[];
    communityVerificationDone: boolean | null;
    homeVisitDone: boolean | null;
    emergencyProcedure: boolean | null;
    emergencyReason: string | null;
    gpsRecorded: boolean | null;
    gpsLat: number | null;
    gpsLng: number | null;
    photosTaken: boolean | null;
    photoConsent: boolean | null;
  };
  economicEmpowerment: EconomicEmpowerment;
};

export type SectionKey = keyof AssessmentSections;

export type AssessmentTotals = {
  totalMonthlyIncome?: number | null;
  totalMonthlyExpenditure?: number | null;
  membersMonthlyIncome?: number | null;
  [key: string]: number | null | undefined;
};

export type ScoreSection = {
  key: string;
  label: string;
  score: number;
  max: number;
  reason?: string | null;
  inputs?: Record<string, unknown> | null;
};

export type AssessmentScore = {
  id?: string;
  status?: "CURRENT" | "SUPERSEDED" | string;
  totalScore: number;
  maxScore: number;
  riskCategory: RiskCategory;
  preliminaryRecommendation?: OfficerRecommendation | null;
  scoringConfigVersion?: number | null;
  calculatedAt?: string | null;
  calculatedBy?: string | null;
  calculatedByName?: string | null;
  sections: ScoreSection[];
  dataQualityFlags?: (string | { code?: string; message?: string })[] | null;
};

export type AssessmentDocument = {
  id: string;
  documentType: string;
  originalFilename?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
  uploadedAt?: string | null;
  uploadedBy?: string | null;
  uploadedByName?: string | null;
};

export type AssessmentApplicant = {
  id?: string;
  beneficiaryId?: string;
  bin?: string | null;
  fullName?: string | null;
  phone?: string | null;
  dateOfBirth?: string | null;
  estimatedAge?: number | null;
  bankAccount?: BankAccount | null;
  /** The detail endpoint sends `sex`; `gender` is the beneficiary record's name for it. */
  sex?: string | null;
  gender?: string | null;
  maritalStatus?: string | null;
  religion?: string | null;
  primaryLanguage?: string | null;
  primaryLanguageOther?: string | null;
  region?: string | null;
  zone?: string | null;
  woreda?: string | null;
  kebele?: string | null;
  addressLine?: string | null;
};

export type AssessmentSignOffs = {
  submittedBy?: string | null;
  submittedByName?: string | null;
  submittedAt?: string | null;
  reviewedBy?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewComment?: string | null;
  cancelledBy?: string | null;
  cancelledByName?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
};

export type Assessment = Omit<Partial<AssessmentSections>, "household"> & {
  household?: HouseholdRecord | null;
  id: string;
  assessmentNumber?: string | null;
  /**
   * The detail endpoint sends this only as `applicant.beneficiaryId`; read it
   * with `assessmentBeneficiaryId()`.
   */
  beneficiaryId?: string | null;
  status: AssessmentStatus;
  applicant?: AssessmentApplicant | null;
  /**
   * Section M as the detail endpoint returns it (top level). Writes still go
   * in `vulnerability.vulnerabilities`; `draftFromAssessment` reads both.
   */
  vulnerabilities?: string[] | null;
  assessmentInfo?: AssessmentSections["assessmentInfo"] & {
    region?: string | null;
    zone?: string | null;
    woreda?: string | null;
    kebele?: string | null;
    /** What the detail endpoint sends; `officerSub` is the older name. */
    assessmentOfficerSub?: string | null;
    officerSub?: string | null;
    officerName?: string | null;
    supervisorSub?: string | null;
    supervisorName?: string | null;
    branchId?: string | null;
    branchName?: string | null;
  };
  totals?: AssessmentTotals | null;
  warningAcknowledgements?: Record<string, string> | null;
  recommendation?: {
    officerRecommendation?: OfficerRecommendation | null;
    /** What the detail endpoint sends; read with `recommendationReasonOf()`. */
    reason?: string | null;
    recommendationReason?: string | null;
    systemRecommendation?: OfficerRecommendation | null;
  } | null;
  signOffs?: AssessmentSignOffs | null;
  /** Null until the branch approves, and after an ADMIN send-back. */
  pool?: AssessmentPool | null;
  documents?: AssessmentDocument[] | null;
  score?: AssessmentScore | null;
  eeReadiness?: EeReadiness | null;
  eeReadinessReasons?: EeReadinessReason[] | null;
  eeReadinessConfigVersion?: number | null;
  createdAt?: string | null;
  updatedAt?: string | null;
};

export type AssessmentListItem = {
  id: string;
  assessmentNumber?: string | null;
  beneficiaryId: string;
  beneficiaryName?: string | null;
  fullName?: string | null;
  bin?: string | null;
  status: AssessmentStatus;
  assessmentDate?: string | null;
  totalScore?: number | null;
  maxScore?: number | null;
  riskCategory?: RiskCategory | null;
  /** The assessment's branch; bulk reassign groups by it. */
  branchId?: string | null;
  branchName?: string | null;
  officerName?: string | null;
  submittedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  /** Set at submit (RR 25.3); list rows carry no reasons (answer 7.7). */
  eeReadiness?: EeReadiness | null;
  /** The EE answers on list and pool rows (answers 7.7, 7.8); whitelist pool rows have none. */
  eeInterested?: boolean | null;
  eeActivityType?: string | null;
  eePreferredMode?: string | null;
  eeCapitalRequiredEtb?: number | null;
  track?: PoolTrack | null;
};

/** `code` comes with the next backend release (answer 6.2), with the same codes as the submit 422. */
export type ValidationIssue = { field: string; message: string; code?: string };
export type ValidationWarning = { code: string; message: string };

export type AssessmentValidation = {
  valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationWarning[];
  sectionsComplete: Partial<Record<SectionKey | "beneficiary", boolean>>;
  householdSummary?: HouseholdSummary | null;
  totals?: AssessmentTotals | null;
  scorePreview?: AssessmentScore | null;
  /** The readiness this submission would get (7.3), with its reason codes. */
  eeReadinessPreview?: EeReadiness | null;
  eeReadinessReasons?: EeReadinessReason[] | null;
};

export type SubmitAssessmentBody = {
  officerRecommendation: OfficerRecommendation;
  recommendationReason: string;
  warningAcknowledgements: Record<string, string>;
};

// ---- Analytics ----------------------------------------------------------------

export type DateRange = { from: string; to: string };

export type OfficerStats = {
  officerId: string;
  fullName: string;
  range: DateRange;
  byStatus: Partial<Record<AssessmentStatus, number>>;
  averageDaysToSubmit: number | null;
  /** Share (0–1) of submitted assessments returned at least once. */
  returnRate: number | null;
  submittedInRange: number;
  coverage: {
    assignmentId: string;
    branchId?: string | null;
    branchName?: string | null;
    region?: string | null;
    beneficiaries: number;
    pendingAssessment: number;
    assessed: number;
  }[];
};

export type AnalyticsOverview = {
  range: DateRange;
  beneficiaries: {
    total: number;
    newInRange: number;
    byLifecycle: Partial<Record<LifecycleStatus, number>>;
    byVerification: Record<string, number>;
    byType: Record<string, number>;
    duplicatesPending: number;
  };
  assessments: {
    byStatus: Partial<Record<AssessmentStatus, number>>;
    byRisk: Partial<Record<RiskCategory, number>>;
    averageScore: number | null;
    submittedInRange: number;
    decidedInRange: number;
    turnaroundDays: {
      submitToDecisionMedian: number | null;
      approvalToPoolMedian: number | null;
    };
    officerVsSystemAgreementRate: number | null;
  };
  codes: { available: number; reserved: number; consumed: number; revoked: number };
};

export type TimeseriesMetric = "registrations" | "assessmentsSubmitted" | "decisions" | "pooled";

export type AnalyticsTimeseries = {
  interval: "day" | "week" | "month";
  range: DateRange;
  metrics: TimeseriesMetric[];
  points: ({ period: string } & Partial<Record<TimeseriesMetric, number>>)[];
};

export type ScoreDistribution = {
  max: number;
  bucket: number;
  scored: number;
  buckets: { from: number; to: number; count: number }[];
  thresholds: { high: number; medium: number };
};

export type AnalyticsAreaRow = {
  id: string;
  name: string;
  region: string | null;
  beneficiaries: number;
  pendingAssessment: number;
  underAssessment: number;
  submitted: number;
  approved: number;
  averageScore: number | null;
  highRisk: number;
  codesAvailable: number | null;
};

export type AnalyticsBreakdown = {
  by: string;
  total: number;
  items: { key: string; count: number }[];
};

export type OfficerHome = {
  range: DateRange;
  drafts: number;
  returned: number;
  submittedInRange: number;
  approvedInRange: number;
  beneficiariesPendingAssessment: number;
  averageDaysToSubmit: number | null;
  recent: {
    assessmentId: string;
    assessmentNumber?: string | null;
    beneficiaryName?: string | null;
    status: AssessmentStatus;
    updatedAt: string;
  }[];
};

export type BranchHome = {
  range: DateRange;
  reviewQueue: number;
  reviewedInRange: Partial<Record<"APPROVED" | "RETURNED" | "REJECTED" | "DEFERRED", number>>;
  medianReviewDays: number | null;
  registrationsPerWeek: { week: string; registrations: number }[];
  codesUsedPerWeek: { week: string; codesUsed: number }[];
  assessmentsPerOfficer: {
    officerSub: string;
    officerName?: string | null;
    open: number;
    submittedInRange: number;
    approvedInRange: number;
  }[];
};

// ---- Disbursement pool ------------------------------------------------------

/** The 30/70 track of a pooled household and its payouts (RR 25.3). */
export type PoolTrack = "ECONOMIC_EMPOWERMENT" | "DIRECT_ASSISTANCE";

export type PoolEntry = {
  /** ASSESSMENT: a branch-approved assessment; WHITELIST: a FAST_TRACK household without one. */
  source: "ASSESSMENT" | "WHITELIST";
  assessmentId?: string;
  whitelistEntryId?: string;
  assessmentNumber?: string;
  beneficiaryId: string;
  /**
   * `institution` rows come only from FAST_TRACK entries (source WHITELIST): no
   * score, risk, asnaf or EE fields, Direct assistance only, and `fullName` is
   * the registered name. Absent from servers before the institution change.
   */
  beneficiaryType?: BeneficiaryType | null;
  fullName?: string | null;
  phone?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  region?: string | null;
  woreda?: string | null;
  score?: number | null;
  maxScore?: number | null;
  riskCategory?: RiskCategory | null;
  whitelistEffect?: WhitelistEffect | null;
  assessmentStatus?: AssessmentStatus;
  poolStatus: PoolStatus;
  poolStatusBy?: string | null;
  poolStatusAt?: string | null;
  poolStatusReason?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  bankAccount?: BankAccount | null;
  /** The household code (RR 25.4). */
  bin?: string | null;
  /** The 30/70 track (RR 25.3); rows pooled before it are Direct assistance. */
  track?: PoolTrack | null;
  /** Keycloak id of whoever last set the track; show `trackChangedByName` (filled from the next release, 7.8). */
  trackChangedBy?: string | null;
  trackChangedByName?: string | null;
  trackChangedAt?: string | null;
  /** Sent back with a track change; a stale one is refused (409 VERSION_CONFLICT). */
  version?: number | null;
  eeReadiness?: EeReadiness | null;
  /** The EE answers on list and pool rows (answers 7.7, 7.8); whitelist pool rows have none. */
  eeInterested?: boolean | null;
  eeActivityType?: string | null;
  eePreferredMode?: string | null;
  eeCapitalRequiredEtb?: number | null;
};

// ---- Whitelist ----------------------------------------------------------------

export type WhitelistStatus = "PENDING_APPROVAL" | "ACTIVE" | "REJECTED" | "REVOKED";

export type WhitelistEvidence = {
  id: string;
  fileName?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
  uploadedBy?: string | null;
  uploadedAt?: string | null;
  /** Upstream path, e.g. /api/beneficiaries/v1/whitelist-entries/7/evidence/3/content */
  contentUrl?: string | null;
};

export type WhitelistEntry = {
  id: string;
  beneficiaryId: string;
  beneficiaryName?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  region?: string | null;
  effect: WhitelistEffect;
  reasonCode: string;
  justification?: string | null;
  communityVerificationNote?: string | null;
  status: WhitelistStatus;
  requestedBy?: string | null;
  requestedByName?: string | null;
  requestedAt?: string | null;
  decidedBy?: string | null;
  decidedByName?: string | null;
  decidedAt?: string | null;
  decisionComment?: string | null;
  revokedBy?: string | null;
  revokedAt?: string | null;
  revocationReason?: string | null;
  poolStatus?: PoolStatus | null;
  poolStatusAt?: string | null;
  poolStatusReason?: string | null;
  evidence?: WhitelistEvidence[];
};

export type BeneficiaryWhitelist = {
  /** The pending or active entry, if any. */
  current?: WhitelistEntry | null;
  history: WhitelistEntry[];
};
