import {
  Banknote,
  Building2,
  Calculator,
  ArrowRightLeft,
  ClipboardCheck,
  History,
  KeyRound,
  Coins,
  FileText,
  HandHeart,
  Inbox,
  ListChecks,
  MapPinned,
  Newspaper,
  LayoutDashboard,
  Network,
  Settings2,
  SlidersHorizontal,
  Store,
  UserPlus,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import type { SessionInfo } from "@/lib/api/types";
import portal from "@/lib/i18n/dictionaries/en/portal";

/**
 * hq: any head-office staff (ADMIN or FIELD_OFFICER; a roleless account only
 * when TRUST_ROLELESS_ACCOUNTS is on); admin / officer / branch: that role only.
 */
export type NavAudience = "hq" | "admin" | "officer" | "branch";

export type NavItem = {
  /** The item's name in the portal dictionary (`nav.items`). */
  key: keyof NavTexts["items"];
  /** English name; the sidebar shows `nav.items[key]` in the user's language. */
  title: string;
  url: string;
  icon: LucideIcon;
  audience: NavAudience[];
};

export type NavSection = {
  /** The section's name in the portal dictionary (`nav.sections`). */
  key: keyof NavTexts["sections"];
  /** English name, like NavItem.title. */
  label: string;
  items: NavItem[];
};

type NavTexts = typeof portal.nav;
type UntitledSection = Omit<NavSection, "label" | "items"> & { items: Omit<NavItem, "title">[] };

/** The sections with their English names, from the dictionary. */
function withTitles(sections: UntitledSection[]): NavSection[] {
  return sections.map((section) => ({
    ...section,
    label: portal.nav.sections[section.key],
    items: section.items.map((item) => ({ ...item, title: portal.nav.items[item.key] })),
  }));
}

export const NAV_SECTIONS: NavSection[] = withTitles([
  {
    key: "workspace",
    items: [
      {
        key: "overview",
        url: "/dashboard",
        icon: LayoutDashboard,
        audience: ["hq"],
      },
      {
        key: "beneficiaries",
        url: "/dashboard/beneficiary",
        icon: Users,
        audience: ["hq"],
      },
      {
        key: "register",
        url: "/dashboard/register",
        icon: UserPlus,
        audience: ["hq"],
      },
      {
        key: "institutions",
        url: "/dashboard/institutions",
        icon: Building2,
        audience: ["hq"],
      },
      {
        key: "assessments",
        url: "/dashboard/assessments",
        icon: ClipboardCheck,
        audience: ["hq", "branch"],
      },
      {
        key: "branch",
        url: "/dashboard/branch",
        icon: Store,
        audience: ["branch"],
      },
    ],
  },
  {
    key: "administration",
    items: [
      {
        key: "pool",
        url: "/dashboard/pool",
        icon: Inbox,
        audience: ["admin"],
      },
      {
        key: "disbursements",
        url: "/dashboard/disbursements",
        icon: Banknote,
        audience: ["admin"],
      },
      {
        key: "whitelist",
        url: "/dashboard/whitelist",
        icon: ListChecks,
        audience: ["admin"],
      },
      {
        key: "bankChanges",
        url: "/dashboard/bank-changes",
        icon: ArrowRightLeft,
        audience: ["admin"],
      },
      {
        key: "branches",
        url: "/dashboard/branches",
        icon: Network,
        audience: ["admin"],
      },
      {
        key: "fieldOfficers",
        url: "/dashboard/field-officers",
        icon: UserCog,
        audience: ["admin"],
      },
      {
        key: "staff",
        url: "/dashboard/staff",
        icon: KeyRound,
        audience: ["admin"],
      },
      {
        key: "scoring",
        url: "/dashboard/scoring-config",
        icon: SlidersHorizontal,
        audience: ["admin"],
      },
    ],
  },
  {
    key: "zakat",
    items: [
      {
        key: "zakatPayments",
        url: "/dashboard/zakat/payments",
        icon: Wallet,
        audience: ["admin"],
      },
      {
        key: "prices",
        url: "/dashboard/zakat/prices",
        icon: Coins,
        audience: ["admin"],
      },
      {
        key: "rules",
        url: "/dashboard/zakat/rules",
        icon: Calculator,
        audience: ["admin"],
      },
      {
        key: "causes",
        url: "/dashboard/zakat/causes",
        icon: HandHeart,
        audience: ["admin"],
      },
      {
        key: "regions",
        url: "/dashboard/zakat/regions",
        icon: MapPinned,
        audience: ["admin"],
      },
      {
        key: "stories",
        url: "/dashboard/zakat/stories",
        icon: Newspaper,
        audience: ["admin"],
      },
      {
        key: "reports",
        url: "/dashboard/zakat/reports",
        icon: FileText,
        audience: ["admin"],
      },
      {
        key: "zakatSettings",
        url: "/dashboard/zakat/settings",
        icon: Settings2,
        audience: ["admin"],
      },
      {
        key: "auditLog",
        url: "/dashboard/zakat/audit-log",
        icon: History,
        audience: ["admin"],
      },
    ],
  },
]);

export function isFieldOfficer(session: SessionInfo | null) {
  return session?.roles.includes("FIELD_OFFICER") ?? false;
}

/**
 * Deny by default: no session (not loaded, signed out, or an account without
 * an EZAC role) sees nothing. Callers show a skeleton while the session loads
 * instead of asking this.
 */
export function canSee(audience: NavAudience[], session: SessionInfo | null) {
  if (!session) return false;
  const { isAdmin, isBranch, isStaff } = session;

  return audience.some((target) => {
    if (target === "branch") return isBranch;
    if (target === "admin") return isAdmin;
    if (target === "officer") return isFieldOfficer(session);
    return isStaff && !isBranch;
  });
}

export function isActivePath(pathname: string, url: string) {
  return url === "/dashboard"
    ? pathname === "/dashboard"
    : pathname === url || pathname.startsWith(`${url}/`);
}

/** Breadcrumb labels for dashboard path segments, in English; they match the sidebar names (nav.segments). */
export const SEGMENT_LABELS: Readonly<Record<string, string>> = portal.nav.segments;

/** Labels that depend on the folder above, keyed `<parent>/<segment>` (nav.sectionSegments). */
export const SECTION_SEGMENT_LABELS: Readonly<Record<string, string>> = portal.nav.sectionSegments;

/** Folders with no page of their own; their crumb is plain text, not a link. */
export const UNLINKED_SEGMENTS = new Set(["/dashboard/zakat"]);

export type RoleKey = keyof typeof portal.chrome.roles;

/** Which role name the user menu shows (`chrome.roles`). */
export function roleKey(session: SessionInfo): RoleKey {
  if (session.isAdmin) return "admin";
  if (session.isBranch) return "branch";
  if (session.roles.includes("FIELD_OFFICER")) return "fieldOfficer";
  return "staff";
}

/** The user's role in English, e.g. "Branch officer". */
export function roleLabel(session: SessionInfo): string {
  return portal.chrome.roles[roleKey(session)];
}
