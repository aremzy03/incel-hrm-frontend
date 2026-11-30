import { useQuery } from "@tanstack/react-query";

import { ApiError, apiGet } from "@/lib/api-client";

const DASHBOARD_TIMEOUT_MS = 20000;

function combineSignals(signals: AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    signal.addEventListener("abort", () => controller.abort(signal.reason), {
      once: true,
    });
  }
  return controller.signal;
}

export type DashboardModule = "leave" | "loan" | "appraisal";

export interface DashboardAction {
  module: DashboardModule;
  id: string;
  title: string;
  subtitle: string;
  href: string;
  waiting_since: string;
}

export interface DashboardQuickAction {
  label: string;
  href: string;
}

export type OutOfOfficeScope = "unit" | "department" | "company" | "none";

export interface OutOfOfficePerson {
  id: string;
  name: string;
  leave_type: string;
  until: string;
  place: string;
}

export interface OutOfOffice {
  scope: OutOfOfficeScope;
  scope_label: string;
  count: number;
  people: OutOfOfficePerson[];
}

export interface PlacementGroup {
  name: string | null;
  lead_id: string | null;
  lead_name: string | null;
}

export interface Placement {
  department: PlacementGroup;
  unit: PlacementGroup;
  team: PlacementGroup;
}

export interface StaffDashboard {
  actions: DashboardAction[];
  leave: {
    available_days: string;
    pending_count: number;
    queue_count: number | null;
    out_today_count: number | null;
  };
  loans: {
    draft_count: number;
    pending_count: number;
    active_count: number;
    queue_count: number | null;
  };
  appraisals: {
    own_status: string | null;
    own_status_label: string | null;
    own_actionable_count: number;
    team_or_org_count: number | null;
    team_or_org_label: string | null;
  };
  quick_actions: DashboardQuickAction[];
  out_of_office: OutOfOffice;
  placement: Placement;
}

export function useStaffDashboard(enabled: boolean) {
  return useQuery({
    queryKey: ["staff-dashboard"],
    queryFn: async ({ signal }) => {
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), DASHBOARD_TIMEOUT_MS);
      try {
        return await apiGet<StaffDashboard>(
          "dashboard/",
          combineSignals([signal, timeout.signal])
        );
      } catch (error) {
        if (timeout.signal.aborted && !signal.aborted) {
          throw new ApiError(408, {
            detail: "The dashboard took too long to respond.",
          });
        }
        throw error;
      } finally {
        clearTimeout(timer);
      }
    },
    enabled,
  });
}

export function formatUntilDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return "—";
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatWaitingSince(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  });
}
