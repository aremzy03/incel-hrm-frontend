"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CalendarDays,
  ClipboardList,
  Clock,
  FileEdit,
  Users,
} from "lucide-react";
import { PageHeader } from "@/components/hrm/ui/PageHeader";
import { ApiError } from "@/lib/api-client";
import { StatCard } from "@/components/hrm/ui/StatCard";
import { DataTable } from "@/components/hrm/ui/DataTable";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import {
  formatUntilDate,
  formatWaitingSince,
  useStaffDashboard,
  type DashboardAction,
  type OutOfOffice,
  type Placement,
  type StaffDashboard,
} from "@/lib/api/dashboard";
import { canViewAllAppraisals, canViewTeamAppraisals } from "@/lib/rbac";
import { formatLeaveDays } from "@/lib/leave/format";
import { cn } from "@/lib/utils";

const MODULE_LABEL: Record<DashboardAction["module"], string> = {
  leave: "Leave",
  loan: "Loan",
  appraisal: "Appraisal",
};

const APPRAISAL_STATUS_SHORT: Record<string, string> = {
  NOT_STARTED: "Not started",
  DRAFT: "Draft",
  SELF_SUBMITTED: "Submitted",
  PENDING_APPRAISEE_ACCEPTANCE: "Your sign-off",
  PENDING_HR_CALIBRATION: "With HR",
  PENDING_MANAGEMENT_DECISION: "With management",
  FINALIZED: "Final",
  REOPENED_FOR_EMPLOYEE: "Reopened",
  REOPENED_FOR_SUPERVISOR: "With supervisor",
};

type DashSeat = {
  label: string;
  value: string;
  href: string;
  icon: ReactNode;
  accent?: "default" | "warning";
};

type LedgerRow = {
  label: string;
  value: string;
  href: string;
  warn?: boolean;
};

function appraisalViewAll(user: Parameters<typeof canViewAllAppraisals>[0]): string {
  if (canViewAllAppraisals(user)) return "/appraisals/all";
  if (canViewTeamAppraisals(user)) return "/appraisals/team";
  return "/appraisals/me";
}

function appraisalShort(data: StaffDashboard): string {
  const status = data.appraisals.own_status;
  if (!status) return "None";
  return (
    APPRAISAL_STATUS_SHORT[status] ??
    data.appraisals.own_status_label ??
    status
  );
}

function scopeHref(label: string): string {
  return label === "Team to review" ? "/appraisals/team" : "/appraisals/all";
}

function countWarn(count: number): "warning" | "default" {
  return count > 0 ? "warning" : "default";
}

function availableDaysSeat(data: StaffDashboard): DashSeat {
  return {
    label: "Available days",
    value: formatLeaveDays(data.leave.available_days),
    href: "/leave",
    icon: <CalendarDays />,
  };
}

function readySeat(data: StaffDashboard): DashSeat {
  return {
    label: "Ready for you",
    value: String(data.appraisals.own_actionable_count),
    href: "/appraisals/me",
    icon: <ClipboardList />,
    accent: countWarn(data.appraisals.own_actionable_count),
  };
}

function headlineSeats(data: StaffDashboard): DashSeat[] {
  const leaveQueue = typeof data.leave.queue_count === "number";
  const loanQueue = typeof data.loans.queue_count === "number";
  const scopeLabel = data.appraisals.team_or_org_label;
  const hasScope =
    typeof data.appraisals.team_or_org_count === "number" && Boolean(scopeLabel);

  const leave: DashSeat = leaveQueue
    ? {
        label: "Leave waiting on you",
        value: String(data.leave.queue_count),
        href: "/leave/admin",
        icon: <Clock />,
        accent: countWarn(data.leave.queue_count ?? 0),
      }
    : availableDaysSeat(data);

  const loans: DashSeat =
    loanQueue
      ? {
          label: "Loans waiting on you",
          value: String(data.loans.queue_count),
          href: "/loans/admin",
          icon: <Clock />,
          accent: countWarn(data.loans.queue_count ?? 0),
        }
      : {
          label: "Loan drafts",
          value: String(data.loans.draft_count),
          href: "/loans",
          icon: <FileEdit />,
        };

  const appraisals: DashSeat = hasScope
    ? {
        label: scopeLabel as string,
        value: String(data.appraisals.team_or_org_count),
        href: scopeHref(scopeLabel as string),
        icon: <Users />,
        accent: countWarn(data.appraisals.team_or_org_count ?? 0),
      }
    : {
        label: "Your appraisal",
        value: appraisalShort(data),
        href: "/appraisals/me",
        icon: <ClipboardList />,
      };

  return [leave, loans, appraisals, leaveQueue ? availableDaysSeat(data) : readySeat(data)];
}

function leaveLedger(data: StaffDashboard): LedgerRow[] {
  const rows: LedgerRow[] = [
    {
      label: "Available days",
      value: formatLeaveDays(data.leave.available_days),
      href: "/leave",
    },
    {
      label: "Pending requests",
      value: String(data.leave.pending_count),
      href: "/leave/history",
      warn: data.leave.pending_count > 0,
    },
  ];
  if (typeof data.leave.queue_count === "number") {
    rows.push({
      label: "Waiting on you",
      value: String(data.leave.queue_count),
      href: "/leave/admin",
      warn: data.leave.queue_count > 0,
    });
  }
  if (typeof data.leave.out_today_count === "number") {
    rows.push({
      label: "Out today",
      value: String(data.leave.out_today_count),
      href: "/dashboard/calendar",
    });
  }
  return rows;
}

function loanLedger(data: StaffDashboard): LedgerRow[] {
  const rows: LedgerRow[] = [
    {
      label: "Drafts",
      value: String(data.loans.draft_count),
      href: "/loans",
    },
    {
      label: "Pending requests",
      value: String(data.loans.pending_count),
      href: "/loans",
      warn: data.loans.pending_count > 0,
    },
    {
      label: "Active Loans",
      value: String(data.loans.active_count),
      href: "/loans",
    },
  ];
  if (typeof data.loans.queue_count === "number") {
    rows.push({
      label: "Waiting on you",
      value: String(data.loans.queue_count),
      href: "/loans/admin",
      warn: data.loans.queue_count > 0,
    });
  }
  return rows;
}

function appraisalLedger(data: StaffDashboard): LedgerRow[] {
  const rows: LedgerRow[] = [
    {
      label: "Your appraisal",
      value: appraisalShort(data),
      href: "/appraisals/me",
    },
    {
      label: "Ready for you",
      value: String(data.appraisals.own_actionable_count),
      href: "/appraisals/me",
      warn: data.appraisals.own_actionable_count > 0,
    },
  ];
  const scopeLabel = data.appraisals.team_or_org_label;
  if (typeof data.appraisals.team_or_org_count === "number" && scopeLabel) {
    rows.push({
      label: scopeLabel,
      value: String(data.appraisals.team_or_org_count),
      href: scopeHref(scopeLabel),
      warn: data.appraisals.team_or_org_count > 0,
    });
  }
  return rows;
}

function DashboardHeader() {
  return (
    <PageHeader
      className="mb-0"
      title="Home"
      subtitle="What is waiting on you, and where your leave, loans, and appraisal stand."
    />
  );
}

const PLACEMENT_CELLS = [
  {
    key: "department" as const,
    label: "Department",
    leadLabel: "Line manager",
    emptyLead: "No line manager yet",
  },
  {
    key: "unit" as const,
    label: "Unit",
    leadLabel: "Supervisor",
    emptyLead: "No supervisor yet",
  },
  {
    key: "team" as const,
    label: "Team",
    leadLabel: "Team lead",
    emptyLead: "No team lead yet",
  },
];

function placementLead(
  leadName: string | null,
  leadId: string | null,
  emptyLead: string,
  selfId?: string,
) {
  if (!leadName) return emptyLead;
  return leadId && leadId === selfId ? `${leadName} (you)` : leadName;
}

function PlacementStrip({
  placement,
  selfId,
}: {
  placement: Placement;
  selfId?: string;
}) {
  return (
    <section aria-label="Where you sit" className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
      {PLACEMENT_CELLS.map((cell) => {
        const group = placement[cell.key];
        const groupName = group.name ?? "Not assigned";
        const lead = placementLead(group.lead_name, group.lead_id, cell.emptyLead, selfId);
        return (
          <div
            key={cell.key}
            className="min-w-0 rounded-xl border border-outline-variant bg-surface-container-lowest px-6 py-4 custom-shadow"
          >
            <p className="text-label-md font-bold tracking-wider text-on-surface-variant uppercase">
              {cell.label}
            </p>
            <p className="mt-1 truncate text-title-sm font-semibold text-on-surface" title={groupName}>
              {groupName}
            </p>
            <p className="mt-3 text-body-md text-on-surface-variant">{cell.leadLabel}</p>
            <p className="truncate text-body-md font-medium text-on-surface" title={lead}>
              {lead}
            </p>
          </div>
        );
      })}
    </section>
  );
}

function actionRowLabel(action: DashboardAction): string {
  const detail = action.subtitle ? `, ${action.subtitle}` : "";
  return `Open ${MODULE_LABEL[action.module]} for ${action.title}${detail}`;
}

const textLinkClass =
  "inline-flex min-h-11 items-center gap-1 rounded-sm text-body-md font-semibold text-primary-container hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function ModulePanel({
  title,
  headingId,
  href,
  rows,
}: {
  title: string;
  headingId: string;
  href: string;
  rows: LedgerRow[];
}) {
  return (
    <section className="flex min-w-0 flex-col gap-4" aria-labelledby={headingId}>
      <div className="flex items-center justify-between gap-4">
        <h2 id={headingId} className="text-title-sm font-semibold text-on-surface">
          {title}
        </h2>
        <Link href={href} className={cn(textLinkClass, "shrink-0")}>
          View all <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      <div className="rounded-xl border border-outline-variant bg-surface-container-lowest custom-shadow">
        <ul className="divide-y divide-outline-variant">
          {rows.map((row) => (
            <li key={row.label}>
              <Link
                href={row.href}
                className="flex min-h-11 min-w-0 items-center justify-between gap-4 px-6 py-3 text-body-md transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span className="min-w-0 break-words text-on-surface">{row.label}</span>
                <span
                  title={row.value}
                  className={cn(
                    "min-w-0 max-w-[65%] truncate text-right font-semibold tabular-nums",
                    row.warn ? "text-amber-700 dark:text-amber-300" : "text-on-surface"
                  )}
                >
                  {row.value}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const SKELETON_PANELS = [
  ["leave-strip-heading", "Leave"],
  ["loans-strip-heading", "Loans"],
  ["appraisals-strip-heading", "Appraisals"],
] as const;

function useDelayedFlag(active: boolean, delayMs = 8000) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!active) {
      setReady(false);
      return;
    }
    const timer = window.setTimeout(() => setReady(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);
  return ready;
}

function isDashboardPayload(data: StaffDashboard | undefined): data is StaffDashboard {
  return Boolean(
    data &&
      Array.isArray(data.actions) &&
      Array.isArray(data.quick_actions) &&
      data.leave &&
      data.loans &&
      data.appraisals &&
      data.out_of_office &&
      Array.isArray(data.out_of_office.people) &&
      data.placement?.department &&
      data.placement?.unit &&
      data.placement?.team
  );
}

function outOfOfficeScope(office: OutOfOffice): string {
  if (office.scope === "unit") {
    return `People in ${office.scope_label} who are on leave today.`;
  }
  if (office.scope === "department") {
    return `People in ${office.scope_label} who are on leave today.`;
  }
  if (office.scope === "company") {
    return "People across the company who are on leave today.";
  }
  return "Your profile has no unit or department, so there is no out-of-office list yet.";
}

function OutOfOfficeList({
  office,
  selfId,
}: {
  office: OutOfOffice;
  selfId?: string;
}) {
  const capped = office.count > office.people.length;
  return (
    <section className="min-w-0 space-y-4" aria-labelledby="out-of-office-heading">
      <div className="min-w-0">
        <h2 id="out-of-office-heading" className="text-title-sm font-semibold text-on-surface">
          Out of office
        </h2>
        <p className="mt-1 text-body-md text-on-surface-variant">{outOfOfficeScope(office)}</p>
      </div>
      <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest custom-shadow">
        {office.people.length === 0 ? (
          <p className="px-6 py-10 text-center text-body-md text-on-surface-variant">
            {office.scope === "none"
              ? "Add a unit or department to your profile to see who is away."
              : "Nobody is on leave today."}
          </p>
        ) : (
          <ul className="divide-y divide-outline-variant">
            {office.people.map((person) => {
              const name = person.id === selfId ? `${person.name} (you)` : person.name;
              return (
                <li
                  key={person.id}
                  className="flex min-h-11 min-w-0 flex-col gap-1 px-6 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-on-surface" title={name}>
                      {name}
                    </span>
                    {person.place ? (
                      <span
                        className="block truncate text-body-md text-on-surface-variant"
                        title={person.place}
                      >
                        {person.place}
                      </span>
                    ) : null}
                  </span>
                  <span className="min-w-0 text-body-md sm:max-w-[45%] sm:shrink-0 sm:text-right">
                    <span className="block truncate text-on-surface" title={person.leave_type}>
                      {person.leave_type}
                    </span>
                    <span className="block tabular-nums text-on-surface-variant">
                      Until {formatUntilDate(person.until)}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {capped ? (
        <p className="text-body-md text-on-surface-variant">
          Showing the first {office.people.length} of {office.count}.
        </p>
      ) : null}
    </section>
  );
}

function failureCopy(error: unknown, refresh: boolean): { title: string; detail: string } {
  if (error instanceof ApiError && error.status === 403) {
    return refresh
      ? {
          title: "You do not have access to refresh this dashboard.",
          detail: "Showing the last update.",
        }
      : {
          title: "You do not have access to this dashboard.",
          detail: "Ask HR if your role should include it.",
        };
  }
  if (error instanceof ApiError && [429, 502, 503, 504].includes(error.status)) {
    return refresh
      ? {
          title: "The refresh did not go through.",
          detail: "Showing the last update. Try again in a moment.",
        }
      : {
          title: "The dashboard is unavailable right now.",
          detail: "Try again in a moment.",
        };
  }
  if (error instanceof ApiError && error.status === 408) {
    return refresh
      ? {
          title: "The refresh is taking too long.",
          detail: "Showing the last update.",
        }
      : {
          title: "The dashboard is taking too long to respond.",
          detail: "Try again in a moment.",
        };
  }
  return refresh
    ? {
        title: "Could not refresh your dashboard.",
        detail: "Showing the last update.",
      }
    : {
        title: "Could not load your dashboard.",
        detail: "Check your connection and try again.",
      };
}

function DashboardSkeleton({
  slow,
  pending,
  onRetry,
}: {
  slow: boolean;
  pending: boolean;
  onRetry?: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <p className="sr-only">Loading your dashboard.</p>
      {slow && onRetry ? (
        <div
          className="flex min-w-0 flex-col items-start gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest px-6 py-4 custom-shadow sm:flex-row sm:items-center sm:justify-between"
          role="status"
          aria-live="polite"
        >
          <p className="text-body-md text-on-surface">This is taking longer than usual.</p>
          <RetryButton pending={pending} onRetry={onRetry} />
        </div>
      ) : null}
      <div aria-busy="true" className="flex min-w-0 flex-col gap-8">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 3 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl bg-surface-container-high" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-xl bg-surface-container-high"
          />
        ))}
      </div>
      <section className="space-y-4" aria-labelledby="quick-actions-heading">
        <h2 id="quick-actions-heading" className="text-title-sm font-semibold text-on-surface">
          Quick actions
        </h2>
        <div className="flex flex-wrap gap-3" aria-hidden="true">
          <div className="h-11 w-36 animate-pulse rounded-xl bg-surface-container-high" />
          <div className="h-11 w-40 animate-pulse rounded-xl bg-surface-container-high" />
        </div>
      </section>
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3 lg:gap-6">
        {SKELETON_PANELS.map(([headingId, title]) => (
          <section key={headingId} className="space-y-4" aria-labelledby={headingId}>
            <h2 id={headingId} className="text-title-sm font-semibold text-on-surface">
              {title}
            </h2>
            <div className="h-36 animate-pulse rounded-xl bg-surface-container-high" />
          </section>
        ))}
      </div>
      <section className="space-y-4" aria-labelledby="out-of-office-heading">
        <h2 id="out-of-office-heading" className="text-title-sm font-semibold text-on-surface">
          Out of office
        </h2>
        <div className="h-24 animate-pulse rounded-xl bg-surface-container-high" />
      </section>
      <section className="space-y-4" aria-labelledby="needs-action-heading">
        <h2 id="needs-action-heading" className="text-title-sm font-semibold text-on-surface">
          Needs your action
        </h2>
        <div className="h-56 animate-pulse rounded-xl bg-surface-container-high" />
      </section>
      </div>
    </div>
  );
}

function RetryButton({
  pending,
  onRetry,
  autoFocus = false,
}: {
  pending: boolean;
  onRetry: () => void;
  autoFocus?: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (autoFocus) buttonRef.current?.focus();
  }, [autoFocus]);

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onRetry}
      disabled={pending}
      aria-busy={pending}
      className={`min-h-11 rounded-xl bg-primary-container px-6 py-3 text-body-md font-semibold text-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-60`}
    >
      {pending ? "Trying again…" : "Try again"}
    </button>
  );
}

function SignInPanel({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      <DashboardHeader />
      <div
        className="rounded-xl border border-outline-variant bg-surface-container-lowest px-6 py-8 text-center custom-shadow"
        role="alert"
      >
        <p className="text-body-md text-on-surface">{title}</p>
        <p className="mt-1 text-body-md text-on-surface-variant">{detail}</p>
        <Link
          href="/"
          className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary-container px-6 py-3 text-body-md font-semibold text-on-primary hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Go to sign in
        </Link>
      </div>
    </div>
  );
}

const PRIMARY_ACTION_HREFS = new Set(["/leave/apply", "/loans/apply"]);

function QuickActions({
  actions,
}: {
  actions: StaffDashboard["quick_actions"];
}) {
  if (actions.length === 0) return null;
  return (
    <section className="min-w-0 space-y-4" aria-labelledby="quick-actions-heading">
      <h2 id="quick-actions-heading" className="text-title-sm font-semibold text-on-surface">
        Quick actions
      </h2>
      <ul className="flex flex-wrap items-center gap-3">
        {actions.map((action) => {
          const primary = PRIMARY_ACTION_HREFS.has(action.href);
          return (
            <li key={`${action.label}-${action.href}`} className="max-w-full">
              {primary ? (
                <Button
                  nativeButton={false}
                  render={<Link href={action.href} />}
                  size="lg"
                  className="h-auto min-h-11 max-w-full whitespace-normal break-words rounded-xl px-6 text-left"
                >
                  {action.label}
                </Button>
              ) : (
                <Link
                  href={action.href}
                  className="inline-flex min-h-11 max-w-full items-center break-words rounded-xl border border-outline-variant bg-surface-container-lowest px-4 py-2 text-left text-body-md font-semibold text-on-surface transition-colors hover:border-primary/30 hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {action.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const EMPTY_ACTIONS =
  "Nothing is waiting on you. New leave, loan, and appraisal work will show up here.";

function EmptyQueue() {
  return (
    <span className="inline-flex flex-col items-center gap-3">
      <span>{EMPTY_ACTIONS}</span>
      <span className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <Link href="/leave/apply" className={textLinkClass}>
          Request leave
        </Link>
        <Link href="/loans/apply" className={textLinkClass}>
          Apply for a loan
        </Link>
      </span>
    </span>
  );
}

function ActionSummary({ action }: { action: DashboardAction }) {
  return (
    <>
      <span className="block min-w-0 truncate font-medium text-on-surface" title={action.title}>
        {action.title}
      </span>
      {action.subtitle ? (
        <span className="block min-w-0 truncate text-body-md text-on-surface-variant" title={action.subtitle}>
          {action.subtitle}
        </span>
      ) : null}
      <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-body-md">
        <span className="text-on-surface-variant">{MODULE_LABEL[action.module] ?? action.module}</span>
        <span className="font-data-table text-data-table tabular-nums text-on-surface">
          {formatWaitingSince(action.waiting_since)}
        </span>
      </span>
    </>
  );
}

function ActionQueue({ actions }: { actions: DashboardAction[] }) {
  const capped = actions.length === 10;
  const rows = actions.map((action) => ({
    request: (
      <span className="block min-w-0">
        <span className="block truncate font-medium text-on-surface" title={action.title}>
          {action.title}
        </span>
        <span className="block truncate text-on-surface-variant" title={action.subtitle}>
          {action.subtitle}
        </span>
      </span>
    ),
    module: MODULE_LABEL[action.module] ?? action.module,
    waiting: formatWaitingSince(action.waiting_since),
  }));

  return (
    <section
      className="min-w-0 space-y-4"
      aria-labelledby="needs-action-heading"
      aria-describedby={capped ? "action-limit-note" : undefined}
    >
      <h2 id="needs-action-heading" className="text-title-sm font-semibold text-on-surface">
        Needs your action
      </h2>
      <ul className="divide-y divide-outline-variant overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest custom-shadow md:hidden">
        {actions.length === 0 ? (
          <li className="px-6 py-10 text-center text-body-md text-on-surface-variant">
            <EmptyQueue />
          </li>
        ) : (
          actions.map((action) => (
            <li key={`${action.module}-${action.id}`} className="min-w-0">
              {action.href ? (
                <Link
                  href={action.href}
                  aria-label={actionRowLabel(action)}
                  className="flex min-h-11 min-w-0 flex-col gap-1 px-6 py-3.5 transition-colors hover:bg-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <ActionSummary action={action} />
                </Link>
              ) : (
                <div className="flex min-w-0 flex-col gap-1 px-6 py-3.5">
                  <ActionSummary action={action} />
                </div>
              )}
            </li>
          ))
        )}
      </ul>
      <div className="hidden md:block">
        <DataTable
          tableClassName="table-fixed"
          columns={[
            { key: "request", label: "Request", className: "w-[52%] max-w-0 overflow-hidden" },
            { key: "module", label: "Module", className: "w-[18%]" },
            { key: "waiting", label: "Waiting since", mono: true, className: "w-[30%]" },
          ]}
          rows={rows}
          getRowHref={(index) => actions[index]?.href || undefined}
          getRowLabel={(index) => {
            const action = actions[index];
            if (!action) return "Open request";
            return actionRowLabel(action);
          }}
          emptyMessage={<EmptyQueue />}
        />
      </div>
      {capped ? (
        <p id="action-limit-note" className="text-body-md text-on-surface-variant">
          Showing the 10 newest.
        </p>
      ) : null}
    </section>
  );
}

export default function StaffDashboardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const dashboard = useStaffDashboard(!!user);
  const payload = isDashboardPayload(dashboard.data) ? dashboard.data : undefined;
  const sessionEnded =
    dashboard.error instanceof ApiError && dashboard.error.status === 401;
  const dashboardWaiting = !!user && !dashboard.data && !dashboard.isError;
  const waiting = authLoading || dashboardWaiting;
  const slowLoad = useDelayedFlag(dashboardWaiting);
  const [slowRetrying, setSlowRetrying] = useState(false);

  if (waiting) {
    return (
      <div className="flex min-w-0 flex-col gap-8">
        <DashboardHeader />
        <DashboardSkeleton
          slow={slowLoad}
          pending={slowRetrying}
          onRetry={
            dashboardWaiting
              ? () => {
                  setSlowRetrying(true);
                  void dashboard.refetch().finally(() => setSlowRetrying(false));
                }
              : undefined
          }
        />
      </div>
    );
  }

  if (!user) {
    return (
      <SignInPanel
        title="Sign in to see your dashboard."
        detail="Your leave, loans, and appraisal work appear after you sign in."
      />
    );
  }

  if (sessionEnded) {
    return (
      <SignInPanel
        title="Your session has ended."
        detail="Sign in again to see your dashboard."
      />
    );
  }

  if (!payload) {
    const copy =
      dashboard.data != null
        ? {
            title: "The dashboard response could not be read.",
            detail: "Try again.",
          }
        : failureCopy(dashboard.error, false);
    return (
      <div className="flex min-w-0 flex-col gap-8">
        <DashboardHeader />
        <div
          className="rounded-xl border border-outline-variant bg-surface-container-lowest px-6 py-8 text-center custom-shadow"
          role="alert"
          aria-busy={dashboard.isFetching}
        >
          <p className="text-body-md text-on-surface">{copy.title}</p>
          <p className="mt-1 text-body-md text-on-surface-variant">{copy.detail}</p>
          <div className="mt-4">
            <RetryButton
              autoFocus
              pending={dashboard.isFetching}
              onRetry={() => {
                void dashboard.refetch();
              }}
            />
          </div>
        </div>
      </div>
    );
  }

  const actions = payload.actions.slice(0, 10);
  const refreshCopy = failureCopy(dashboard.error, true);
  const seats = headlineSeats(payload);

  return (
    <div className="flex min-w-0 flex-col gap-8">
      <DashboardHeader />

      {dashboard.isError ? (
        <div
          className="flex min-w-0 flex-col items-start gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest px-6 py-4 custom-shadow sm:flex-row sm:items-center sm:justify-between"
          role="alert"
          aria-busy={dashboard.isFetching}
        >
          <div className="min-w-0">
            <p className="text-body-md text-on-surface">{refreshCopy.title}</p>
            <p className="mt-1 text-body-md text-on-surface-variant">{refreshCopy.detail}</p>
          </div>
          <RetryButton
            pending={dashboard.isFetching}
            onRetry={() => {
              void dashboard.refetch();
            }}
          />
        </div>
      ) : null}

      <PlacementStrip placement={payload.placement} selfId={user.id} />

      <section aria-label="Your numbers">
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {seats.map((seat) => (
            <StatCard key={seat.label} {...seat} />
          ))}
        </div>
      </section>

      <QuickActions actions={payload.quick_actions} />

      <div className="grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-3 lg:gap-6">
        <ModulePanel
          title="Leave"
          headingId="leave-strip-heading"
          href="/leave"
          rows={leaveLedger(payload)}
        />
        <ModulePanel
          title="Loans"
          headingId="loans-strip-heading"
          href="/loans"
          rows={loanLedger(payload)}
        />
        <ModulePanel
          title="Appraisals"
          headingId="appraisals-strip-heading"
          href={appraisalViewAll(user)}
          rows={appraisalLedger(payload)}
        />
      </div>

      <OutOfOfficeList office={payload.out_of_office} selfId={user.id} />

      <ActionQueue actions={actions} />
    </div>
  );
}
