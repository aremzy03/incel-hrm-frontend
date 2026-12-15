import {
  LayoutDashboard,
  BookOpen,
  CalendarDays,
  Users,
  FilePlus,
  FileText,
  CheckCircle,
  BarChart3,
  UserCircle,
  KeyRound,
  Building2,
  Settings,
  Shield,
  UserMinus,
  ClipboardList,
  UserCheck,
  Star,
  RefreshCcw,
} from "lucide-react";
import type { RoleName } from "@/lib/types/auth";
import { LOAN_APPROVAL_NAV_ROLES } from "@/lib/rbac";

export type ModuleId =
  | "dashboard"
  | "leave"
  | "loans"
  | "users"
  | "profile"
  | "appraisals";

export interface ModuleTab {
  id: ModuleId | "dashboard";
  label: string;
  href: string;
  disabled?: boolean;
  comingSoon?: boolean;
}

export interface SidebarNavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  allowedRoles?: RoleName[];
  /** `data-tour` target for guided module tours */
  tourTarget?: string;
}

export interface ModuleConfig {
  id: ModuleId;
  sectionLabel: string;
  cta?: { label: string; href: string };
  navItems: SidebarNavItem[];
}

const HR_ROLES: RoleName[] = ["HR", "EXECUTIVE_DIRECTOR", "MANAGING_DIRECTOR"];

const LEAVE_APPROVER_ROLES: RoleName[] = [
  "TEAM_LEAD",
  "SUPERVISOR",
  "LINE_MANAGER",
  "HR",
  "EXECUTIVE_DIRECTOR",
  "MANAGING_DIRECTOR",
];

export const MODULE_TABS: ModuleTab[] = [
  { id: "dashboard", label: "Dashboard", href: "/dashboard" },
  { id: "leave", label: "Leave Management", href: "/leave" },
  { id: "loans", label: "Staff Loans", href: "/loans" },
  { id: "appraisals", label: "Appraisals", href: "/appraisals" },
  { id: "users", label: "Users", href: "/users" },
];

export const MODULE_CONFIGS: Record<ModuleId, ModuleConfig> = {
  dashboard: {
    id: "dashboard",
    sectionLabel: "Home",
    navItems: [
      { label: "Home", href: "/dashboard", icon: LayoutDashboard },
      { label: "Publications", href: "/dashboard/publications", icon: BookOpen },
      {
        label: "Leave Calendar",
        href: "/dashboard/calendar",
        icon: CalendarDays,
        tourTarget: "leave-nav-calendar",
      },
    ],
  },
  leave: {
    id: "leave",
    sectionLabel: "Leave Management",
    cta: { label: "Request Leave", href: "/leave/apply" },
    navItems: [
      { label: "Leave Dashboard", href: "/leave", icon: LayoutDashboard },
      {
        label: "Apply for Leave",
        href: "/leave/apply",
        icon: FilePlus,
        tourTarget: "leave-nav-apply",
      },
      {
        label: "Leave History",
        href: "/leave/history",
        icon: FileText,
        tourTarget: "leave-nav-history",
      },
      {
        label: "Approvals",
        href: "/leave/admin",
        icon: CheckCircle,
        allowedRoles: LEAVE_APPROVER_ROLES,
      },
      {
        label: "Leave settings",
        href: "/leave/settings",
        icon: Settings,
        allowedRoles: HR_ROLES,
      },
      {
        label: "Blackout periods",
        href: "/leave/blackouts",
        icon: Shield,
        allowedRoles: HR_ROLES,
      },
      {
        label: "Leave reports",
        href: "/leave/reports",
        icon: BarChart3,
        allowedRoles: HR_ROLES,
      },
      {
        label: "Out of office",
        href: "/leave/delegates",
        icon: UserMinus,
      },
      {
        label: "Leave Reconciliation",
        href: "/leave/reconciliation",
        icon: FileText,
        allowedRoles: ["HR"],
      },
    ],
  },
  loans: {
    id: "loans",
    sectionLabel: "Staff Loans",
    cta: { label: "Apply for Loan", href: "/loans/apply" },
    navItems: [
      { label: "Dashboard", href: "/loans", icon: LayoutDashboard },
      { label: "Apply for Loan", href: "/loans/apply", icon: FilePlus },
      { label: "My Loans", href: "/loans/history", icon: FileText },
      {
        label: "Approvals",
        href: "/loans/admin",
        icon: CheckCircle,
        allowedRoles: [...LOAN_APPROVAL_NAV_ROLES],
      },
      {
        label: "Reports",
        href: "/loans/reports",
        icon: BarChart3,
        allowedRoles: ["HR"],
      },
      {
        label: "Loan settings",
        href: "/loans/settings",
        icon: Settings,
        allowedRoles: ["HR"],
      },
    ],
  },
  users: {
    id: "users",
    sectionLabel: "User Management",
    navItems: [
      { label: "Users", href: "/users", icon: Users },
      { label: "Departments", href: "/departments", icon: Building2 },
    ],
  },
  profile: {
    id: "profile",
    sectionLabel: "Account",
    navItems: [
      { label: "My Profile", href: "/profile", icon: UserCircle },
      { label: "Password", href: "/profile/password", icon: KeyRound },
    ],
  },
  appraisals: {
    id: "appraisals",
    sectionLabel: "Staff Appraisals",
    navItems: [
      {
        label: "My Appraisals",
        href: "/appraisals/me",
        icon: ClipboardList,
        tourTarget: "appraisals-nav-me",
      },
      {
        label: "Team Appraisals",
        href: "/appraisals/team",
        icon: UserCheck,
        allowedRoles: ["LINE_MANAGER", "SUPERVISOR", "HR", "EXECUTIVE_DIRECTOR", "MANAGING_DIRECTOR"] as RoleName[],
      },
      {
        label: "All Appraisals",
        href: "/appraisals/all",
        icon: Star,
        allowedRoles: ["HR", "EXECUTIVE_DIRECTOR", "MANAGING_DIRECTOR"] as RoleName[],
      },
      {
        label: "Cycle Manager",
        href: "/appraisals/admin/cycles",
        icon: RefreshCcw,
        allowedRoles: ["HR"] as RoleName[],
      },
      {
        label: "Template Builder",
        href: "/appraisals/admin/templates",
        icon: Settings,
        allowedRoles: ["HR"] as RoleName[],
      },
    ],
  },
};

export function detectModule(pathname: string): ModuleId {
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) return "dashboard";
  if (pathname.startsWith("/loans")) return "loans";
  if (pathname.startsWith("/users") || pathname.startsWith("/departments") || pathname.startsWith("/units"))
    return "users";
  if (pathname.startsWith("/profile")) return "profile";
  if (pathname.startsWith("/appraisals")) return "appraisals";
  return "leave";
}

export function isModuleTabActive(pathname: string, href: string): boolean {
  if (href === "/dashboard") {
    return pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  }
  if (href === "/leave") {
    return pathname === "/leave" || pathname.startsWith("/leave/");
  }
  if (href === "/loans") {
    return pathname === "/loans" || pathname.startsWith("/loans/");
  }
  if (href === "/users") {
    return (
      pathname === "/users" ||
      pathname.startsWith("/users/") ||
      pathname.startsWith("/departments") ||
      pathname.startsWith("/units")
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function isSidebarItemActive(pathname: string, href: string): boolean {
  if (href === "/dashboard" || href === "/leave" || href === "/loans" || href === "/profile") {
    return pathname === href;
  }
  if (href === "/leave/settings") {
    return pathname === href || pathname.startsWith(`${href}/`);
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function filterNavByRoles(
  items: SidebarNavItem[],
  userRoles: RoleName[],
  extraVisibleHrefs: string[] = []
): SidebarNavItem[] {
  return items.filter((item) => {
    if (extraVisibleHrefs.includes(item.href)) return true;
    if (!item.allowedRoles) return true;
    return item.allowedRoles.some((r) => userRoles.includes(r));
  });
}
