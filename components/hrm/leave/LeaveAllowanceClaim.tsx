"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { X, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useLeaveSettings } from "@/lib/api/leave-settings";
import { listPublicHolidays } from "@/lib/api/public-holidays";
import {
  LEAVE_ALLOWANCE_MIN_DAYS_DEFAULT,
  leaveAllowanceStatusLabel,
  type LeaveAllowanceOffer,
} from "@/lib/leave/allowance";
import { formatRelieverName, isAnnualLeaveType } from "@/lib/leave/reliever";
import { buildHolidayLookup, countWorkingDaysPreview } from "@/lib/public-holidays/utils";
import type { PublicHoliday } from "@/lib/types/public-holidays";
import type { EmployeeMinimal, LeaveAllowanceStatus } from "@/lib/types/leave";

function holidayList(raw: unknown): PublicHoliday[] {
  if (Array.isArray(raw)) return raw as PublicHoliday[];
  const results = (raw as { results?: PublicHoliday[] } | undefined)?.results;
  return results ?? [];
}

function useWorkingDaysPreview(startDate: string, endDate: string, enabled: boolean) {
  const start = startDate ? new Date(`${startDate}T00:00:00`) : null;
  const end = endDate ? new Date(`${endDate}T00:00:00`) : null;
  const startYear = start && !Number.isNaN(start.getTime()) ? start.getFullYear() : null;
  const endYear = end && !Number.isNaN(end.getTime()) ? end.getFullYear() : startYear;
  const years =
    startYear == null
      ? []
      : endYear != null && endYear !== startYear
        ? [startYear, endYear]
        : [startYear];

  const first = useQuery({
    queryKey: ["public-holidays", years[0] ?? "none"],
    queryFn: () => listPublicHolidays(years[0]),
    enabled: enabled && years[0] != null,
  });
  const second = useQuery({
    queryKey: ["public-holidays", years[1] ?? "none"],
    queryFn: () => listPublicHolidays(years[1] as number),
    enabled: enabled && years[1] != null,
  });

  const holidaySet = useMemo(() => {
    return buildHolidayLookup([...holidayList(first.data), ...holidayList(second.data)]).dateSet;
  }, [first.data, second.data]);

  const days =
    enabled && start && end && !Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())
      ? countWorkingDaysPreview(start, end, holidaySet)
      : 0;

  const secondReady = years.length < 2 || second.isSuccess;
  const ready = !enabled || years.length === 0 || (first.isSuccess && secondReady);

  return { days, ready };
}

export function useLeaveAllowanceOffer(params: {
  leaveType: { code?: string; name?: string } | null | undefined;
  startDate: string;
  endDate: string;
  workingDays?: number;
}): LeaveAllowanceOffer & { minDays: number; workingDays: number } {
  const settings = useLeaveSettings();
  const shouldPreview = params.workingDays == null && !!params.startDate && !!params.endDate;
  const preview = useWorkingDaysPreview(params.startDate, params.endDate, shouldPreview);
  const workingDays = params.workingDays ?? (shouldPreview ? preview.days : 0);
  const daysReady = params.workingDays != null || preview.ready;
  const enabled = settings.isSuccess && !!settings.data?.leave_allowance_enabled;
  const minDays = settings.data?.leave_allowance_min_days ?? LEAVE_ALLOWANCE_MIN_DAYS_DEFAULT;
  const hasDates = !!params.startDate && !!params.endDate;
  const eligible =
    enabled &&
    daysReady &&
    hasDates &&
    isAnnualLeaveType(params.leaveType) &&
    Number.isFinite(workingDays) &&
    workingDays >= minDays;

  return {
    ready: settings.isSuccess && daysReady,
    enabled,
    eligible,
    minDays,
    workingDays,
  };
}

export function useLeaveAllowanceSelection(
  params: {
    leaveType: { code?: string; name?: string } | null | undefined;
    startDate: string;
    endDate: string;
    workingDays?: number;
    active?: boolean;
  },
  checked: boolean,
  setChecked: (next: boolean) => void
) {
  const offer = useLeaveAllowanceOffer({
    leaveType: params.active === false ? null : params.leaveType,
    startDate: params.active === false ? "" : params.startDate,
    endDate: params.active === false ? "" : params.endDate,
    workingDays: params.active === false ? 0 : params.workingDays,
  });

  useEffect(() => {
    if (params.active === false) return;
    if (!offer.ready || !offer.enabled) return;
    if (!offer.eligible && checked) setChecked(false);
  }, [params.active, offer.ready, offer.enabled, offer.eligible, checked, setChecked]);

  return offer;
}

function minimumDaysHint(minDays: number): string {
  const label = minDays === 1 ? "working day" : "working days";
  return `Available for annual leave of at least ${minDays} ${label}.`;
}

export function LeaveAllowanceCheckbox({
  id,
  visible,
  minDays,
  checked,
  onCheckedChange,
}: {
  id: string;
  visible: boolean;
  minDays: number;
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
}) {
  if (!visible) return null;
  return (
    <label className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-4">
      <input
        id={id}
        type="checkbox"
        className="mt-1"
        checked={checked}
        onChange={(e) => onCheckedChange(e.target.checked)}
      />
      <span className="text-sm">
        <span className="font-medium text-foreground">Request leave allowance</span>
        <span className="block text-xs text-muted-foreground">{minimumDaysHint(minDays)}</span>
      </span>
    </label>
  );
}

const ALLOWANCE_TONE: Record<Exclude<LeaveAllowanceStatus, "NONE">, string> = {
  REQUESTED: "bg-amber-100 text-amber-800",
  APPROVED: "bg-green-100 text-green-800",
  DECLINED: "bg-red-100 text-red-800",
  WITHDRAWN: "bg-surface-container-high text-on-surface-variant",
};

function formatDecidedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDecider(person: EmployeeMinimal | string | null | undefined): string | null {
  if (!person) return null;
  if (typeof person === "string") {
    const trimmed = person.trim();
    return trimmed || null;
  }
  const name = formatRelieverName(person);
  return name === "Unknown" ? null : name;
}

export function LeaveAllowanceStatus({
  status,
  note,
  decidedBy,
  decidedAt,
  compact = false,
}: {
  status?: LeaveAllowanceStatus | null;
  note?: string | null;
  decidedBy?: EmployeeMinimal | string | null;
  decidedAt?: string | null;
  compact?: boolean;
}) {
  const label = leaveAllowanceStatusLabel(status);
  if (!label || !status || status === "NONE") return null;
  const tone = ALLOWANCE_TONE[status];
  const decider = formatDecider(decidedBy);
  const when = decidedAt ? formatDecidedAt(decidedAt) : null;
  const decidedLine = decider && when
    ? `Decided by ${decider} on ${when}`
    : decider
      ? `Decided by ${decider}`
      : when
        ? `Decided on ${when}`
        : null;
  const declineNote = status === "DECLINED" && note?.trim() ? note.trim() : null;

  return (
    <div className={compact ? "space-y-1" : "mt-4 space-y-1"}>
      {compact ? null : (
        <p className="text-xs text-muted-foreground">Leave allowance</p>
      )}
      <span
        className={cn(
          "inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
          tone
        )}
      >
        {label}
      </span>
      {declineNote ? (
        <p className="text-xs text-muted-foreground">{declineNote}</p>
      ) : null}
      {decidedLine ? (
        <p className="text-xs text-muted-foreground">{decidedLine}</p>
      ) : null}
    </div>
  );
}

export function LeaveAllowanceDecisionDialog({
  action,
  employeeName,
  onClose,
  onConfirm,
  isPending,
}: {
  action: "approve" | "decline";
  employeeName: string;
  onClose: () => void;
  onConfirm: (comment: string) => void;
  isPending: boolean;
}) {
  const dialogId = useId();
  const [comment, setComment] = useState("");
  const isApprove = action === "approve";
  const confirmTitle = isApprove ? "Approve allowance" : "Decline allowance";

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`${dialogId}-title`}
    >
      <div
        className="absolute inset-0 bg-black/30 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground transition hover:bg-muted"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
        <h2 id={`${dialogId}-title`} className="text-lg font-semibold text-foreground">
          {confirmTitle}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {isApprove
            ? `Approve the leave allowance for ${employeeName}?`
            : `Decline the leave allowance for ${employeeName}?`}
        </p>
        {isApprove ? null : (
          <div className="mt-4">
            <label
              htmlFor={`${dialogId}-reason`}
              className="mb-1.5 block text-sm font-medium text-foreground"
            >
              Reason for declining{" "}
              <span className="text-xs font-normal text-destructive">(required)</span>
            </label>
            <textarea
              id={`${dialogId}-reason`}
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Provide a reason to notify the employee..."
              className="w-full resize-none rounded-lg border border-border bg-input px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        )}
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground transition hover:opacity-80"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm(comment.trim())}
            disabled={isPending || (!isApprove && !comment.trim())}
            className={cn(
              "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition hover:opacity-90 disabled:opacity-50",
              isApprove
                ? "bg-primary text-primary-foreground"
                : "bg-destructive text-destructive-foreground"
            )}
          >
            {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {confirmTitle}
          </button>
        </div>
      </div>
    </div>
  );
}
