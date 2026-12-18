import type { User } from "@/lib/types/auth";
import type {
  LeaveAllowanceStatus,
  LeaveRequest,
  LeaveRequestCreatePayload,
} from "@/lib/types/leave";
import { hasRole } from "@/lib/rbac";

export const LEAVE_ALLOWANCE_STATUS_LABEL: Record<LeaveAllowanceStatus, string> = {
  NONE: "",
  REQUESTED: "Requested",
  APPROVED: "Approved",
  DECLINED: "Declined",
  WITHDRAWN: "Withdrawn",
};

export const LEAVE_ALLOWANCE_MIN_DAYS_DEFAULT = 5;

export function leaveAllowanceStatusLabel(
  status: LeaveAllowanceStatus | null | undefined
): string | null {
  if (!status || status === "NONE") return null;
  return LEAVE_ALLOWANCE_STATUS_LABEL[status] ?? null;
}

export interface LeaveAllowanceOffer {
  ready: boolean;
  enabled: boolean;
  eligible: boolean;
  minDays: number;
}

/**
 * Omit the flag until settings and working days are known.
 * When the feature is off, send false so a stored claim is not submitted.
 * Send true only when the request is eligible and the checkbox is on.
 */
export function leaveAllowancePayload(
  offer: LeaveAllowanceOffer,
  checked: boolean
): Pick<LeaveRequestCreatePayload, "request_leave_allowance"> | Record<string, never> {
  if (!offer.ready) return {};
  if (!offer.enabled) return { request_leave_allowance: false };
  return { request_leave_allowance: offer.eligible && checked };
}

export function canDecideLeaveAllowance(
  user: User | null | undefined,
  request: Pick<LeaveRequest, "employee" | "status" | "leave_allowance_status"> | null | undefined
): { canApprove: boolean; canDecline: boolean } {
  const hidden = { canApprove: false, canDecline: false };
  if (!user || !request?.employee) return hidden;
  if (request.employee.id === user.id) return hidden;
  if (!hasRole(user, "HR")) return hidden;
  if (request.status !== "APPROVED") return hidden;
  const status = request.leave_allowance_status ?? "NONE";
  return {
    canApprove:
      status === "REQUESTED" || status === "DECLINED" || status === "WITHDRAWN",
    canDecline: status === "REQUESTED" || status === "APPROVED",
  };
}
