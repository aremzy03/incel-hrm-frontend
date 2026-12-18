"use client";

import { use, useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  User,
  FileText,
  AlertTriangle,
  CheckCircle,
  X,
  XCircle,
  Loader2,
  FileCheck,
  Pencil,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { StatusBadge } from "@/components/hrm/ui/StatusBadge";
import {
  ApprovalChain,
  type ApprovalStep,
} from "@/components/hrm/leave/ApprovalChain";
import { EmployeeLeaveContext } from "@/components/hrm/leave/EmployeeLeaveContext";
import { CalculationSnapshotCard } from "@/components/hrm/leave/CalculationSnapshotCard";
import {
  stitchCardClass,
  stitchFieldClass,
  stitchSelectClass,
  stitchTextareaClass,
} from "@/lib/design/field-styles";
import { apiGet, apiPost, apiPatch, ApiError } from "@/lib/api-client";
import { useAuth } from "@/contexts/AuthContext";
import {
  LEAVE_ATTACHMENT_ACCEPT,
  LEAVE_ATTACHMENT_MAX_FILES,
  cancelLeaveRequest,
  deleteLeaveAttachment,
  filterLeaveAttachmentFiles,
  openLeaveAttachment,
  uploadLeaveAttachment,
  useApproveLeaveAllowance,
  useDeclineLeaveAllowance,
  useEditReconciledLeave,
  useEligibleRelievers,
  useLeaveAttachments,
} from "@/lib/api/leave";
import { useLeaveTypes } from "@/lib/api/leave-types";
import { canUserActOnLeaveRequest } from "@/lib/leave/approval";
import { canDecideLeaveAllowance, leaveAllowancePayload } from "@/lib/leave/allowance";
import {
  LeaveAllowanceCheckbox,
  LeaveAllowanceDecisionDialog,
  LeaveAllowanceStatus,
  useLeaveAllowanceSelection,
} from "@/components/hrm/leave/LeaveAllowanceClaim";
import { isReconciledRequest } from "@/lib/leave/reconciliation";
import { hasRole } from "@/lib/rbac";
import { UserSearchField } from "@/components/hrm/leave/UserSearchField";
import { ReconciledBanner, ReconciledBadge } from "@/components/hrm/leave/ReconciledBadge";
import {
  extractCoverPersonId,
  extractFieldError,
  formatRelieverName,
  isRelieverRequired,
  isRelieverRequiredByPolicy,
  isSickLeaveType,
  shouldShowRelieverField,
} from "@/lib/leave/reliever";
import { FieldLabel } from "@/components/hrm/forms/FieldLabel";
import { RelieverField } from "@/components/hrm/leave/RelieverField";
import { formatLeaveDays } from "@/lib/leave/format";
import { useLeavePolicyResolution } from "@/lib/api/leave-assignments";
import type {
  LeaveRequest,
  LeaveApprovalLog,
  LeaveRequestCreatePayload,
  LeaveStatus,
  LeaveReconcileEditPayload,
} from "@/lib/types/leave";

const PENDING_STATUSES: LeaveStatus[] = [
  "PENDING_TEAM_LEAD",
  "PENDING_SUPERVISOR",
  "PENDING_MANAGER",
  "PENDING_HR",
  "PENDING_ED",
];

function formatFileSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

const APPROVAL_STEP_LABELS = [
  "Team Lead (if applicable)",
  "Unit Supervisor (if applicable)",
  "Line Manager",
  "HR Department",
  "Executive Director",
];

const PENDING_STEP_INDEX: Partial<Record<LeaveStatus, number>> = {
  PENDING_TEAM_LEAD: 0,
  PENDING_SUPERVISOR: 1,
  PENDING_MANAGER: 2,
  PENDING_HR: 3,
  PENDING_ED: 4,
};

function buildApprovalSteps(
  status: LeaveStatus,
  snapshot?: LeaveRequest["workflow_snapshot"]
): ApprovalStep[] {
  const stages = snapshot?.stages;
  if (stages && stages.length > 0) {
    const activeIdx = stages.findIndex((s) => s.status_code === status);
    if (status === "APPROVED") {
      return stages.map((s) => ({
        label: s.label || s.approver_source || s.status_code || "Stage",
        state: "completed" as const,
      }));
    }
    if (status === "REJECTED" || status === "CANCELLED" || status === "DRAFT") {
      return stages.map((s) => ({
        label: s.label || s.approver_source || s.status_code || "Stage",
        state: "upcoming" as const,
      }));
    }
    return stages.map((s, i) => ({
      label: s.label || s.approver_source || s.status_code || "Stage",
      state:
        activeIdx === -1
          ? ("upcoming" as const)
          : i < activeIdx
            ? ("completed" as const)
            : i === activeIdx
              ? ("active" as const)
              : ("upcoming" as const),
    }));
  }
  if (status === "APPROVED") {
    return APPROVAL_STEP_LABELS.map((label) => ({
      label,
      state: "completed" as const,
    }));
  }
  if (status === "REJECTED" || status === "CANCELLED") {
    return APPROVAL_STEP_LABELS.map((label) => ({
      label,
      state: "upcoming" as const,
    }));
  }
  const activeIdx = PENDING_STEP_INDEX[status];
  if (activeIdx === undefined) {
    return APPROVAL_STEP_LABELS.map((label) => ({
      label,
      state: "upcoming" as const,
    }));
  }
  return APPROVAL_STEP_LABELS.map((label, i) => ({
    label,
    state:
      i < activeIdx
        ? ("completed" as const)
        : i === activeIdx
          ? ("active" as const)
          : ("upcoming" as const),
  }));
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTimestamp(ts: string) {
  return new Date(ts).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getActionIcon(action: string) {
  switch (action) {
    case "APPROVE":
      return <CheckCircle className="h-4 w-4 text-green-600" />;
    case "REJECT":
      return <XCircle className="h-4 w-4 text-red-600" />;
    case "CANCEL":
      return <XCircle className="h-4 w-4 text-muted-foreground" />;
    case "RECONCILE":
      return <FileCheck className="h-4 w-4 text-indigo-600" />;
    case "MODIFY":
      return <Pencil className="h-4 w-4 text-blue-600" />;
    default:
      return <Clock className="h-4 w-4 text-yellow-600" />;
  }
}

function approvalLogTitle(log: LeaveApprovalLog): string {
  switch (log.action) {
    case "MODIFY":
      return "Request modified";
    case "RECONCILE":
      return "Reconciled by HR";
    case "APPROVE":
      return "Approved";
    default:
      return log.action_display;
  }
}

type ApprovalModalAction = "approve" | "reject";

function ApproverConfirmModal({
  action,
  request,
  onClose,
  onConfirm,
  isPending,
}: {
  action: ApprovalModalAction;
  request: LeaveRequest;
  onClose: () => void;
  onConfirm: (comment: string) => void;
  isPending: boolean;
}) {
  const dialogId = `leave-approver-${request.id}`;
  const [comment, setComment] = useState("");
  const isApprove = action === "approve";
  const confirmTitle = isApprove ? "Confirm Approval" : "Confirm Rejection";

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
          onClick={onClose}
          className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground transition hover:bg-muted"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <h2
          id={`${dialogId}-title`}
          className="text-lg font-semibold text-foreground"
        >
          {confirmTitle}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {isApprove
            ? "Approving will move this request to the next stage."
            : "Rejecting will end the approval process and notify the employee."}
        </p>

        <div className="mt-4">
          <label
            htmlFor={`${dialogId}-comment`}
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            {isApprove ? (
              <>
                Comment{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  (optional)
                </span>
              </>
            ) : (
              <>
                Reason for rejection{" "}
                <span className="text-xs font-normal text-destructive">
                  (required)
                </span>
              </>
            )}
          </label>
          <textarea
            id={`${dialogId}-comment`}
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={
              isApprove
                ? "Optional comment..."
                : "Provide a reason to notify the employee..."
            }
            className="w-full resize-none rounded-lg border border-border bg-input px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-white transition hover:bg-destructive/90"
          >
            Cancel
          </button>
          <button
            onClick={() => onConfirm(comment.trim())}
            disabled={isPending || (!isApprove && !comment.trim())}
            className={cn(
              "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition hover:opacity-90 disabled:opacity-50",
              isApprove
                ? "bg-primary text-primary-foreground"
                : "bg-destructive text-destructive-foreground"
            )}
          >
            {isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {confirmTitle}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LeaveRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [editForm, setEditForm] = useState<{
    leave_type: string;
    start_date: string;
    end_date: string;
    reason: string;
    cover_person: string;
  } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [coverPersonError, setCoverPersonError] = useState<string | null>(null);
  const [approvalModal, setApprovalModal] = useState<{
    action: ApprovalModalAction;
  } | null>(null);
  const [hrEditOpen, setHrEditOpen] = useState(false);
  const [hrCancelOpen, setHrCancelOpen] = useState(false);
  const [hrEditForm, setHrEditForm] = useState<LeaveReconcileEditPayload & {
    cover_person_id: string | null;
  } | null>(null);
  const [hrEditError, setHrEditError] = useState<string | null>(null);
  const [hrCancelComment, setHrCancelComment] = useState("");
  const [emergencyOverride, setEmergencyOverride] = useState<boolean | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [allowanceChecked, setAllowanceChecked] = useState(false);
  const [allowanceRequestId, setAllowanceRequestId] = useState<string | null>(null);
  const [allowanceDialog, setAllowanceDialog] = useState<"approve" | "decline" | null>(null);
  const { data: attachments = [] } = useLeaveAttachments(id);

  useEffect(() => {
    setEmergencyOverride(null);
    setAttachmentError(null);
  }, [id]);

  const {
    data: request,
    isLoading: requestLoading,
    error: requestError,
  } = useQuery({
    queryKey: ["leave-request", id],
    queryFn: () => apiGet<LeaveRequest>(`leave-requests/${id}`),
  });

  const deptId = useMemo(
    () =>
      typeof user?.department === "string"
        ? user.department
        : user?.department?.id ?? null,
    [user?.department]
  );
  const { data: leaveTypes = [] } = useLeaveTypes();
  const isOwnDraft =
    request?.status === "DRAFT" && request?.employee?.id === user?.id;
  const canEdit = !!request && isOwnDraft;

  if (request && request.id !== allowanceRequestId) {
    setAllowanceRequestId(request.id);
    setAllowanceChecked(!!request.request_leave_allowance);
  }

  const allowanceLeaveType =
    leaveTypes.find((t) => t.id === (editForm?.leave_type ?? request?.leave_type?.id)) ??
    request?.leave_type;
  const allowanceStart = editForm?.start_date ?? request?.start_date ?? "";
  const allowanceEnd = editForm?.end_date ?? request?.end_date ?? "";
  const allowanceDatesMatch =
    !!request &&
    allowanceStart === request.start_date &&
    allowanceEnd === request.end_date;
  const savedWorkingDays = Number(request?.total_working_days);
  const allowanceWorkingDays = request?.is_half_day
    ? Number.isFinite(savedWorkingDays)
      ? savedWorkingDays
      : 0.5
    : allowanceDatesMatch && Number.isFinite(savedWorkingDays)
      ? savedWorkingDays
      : undefined;
  const allowanceOffer = useLeaveAllowanceSelection(
    {
      leaveType: allowanceLeaveType,
      startDate: allowanceStart,
      endDate: allowanceEnd,
      workingDays: allowanceWorkingDays,
      active: canEdit,
    },
    allowanceChecked,
    setAllowanceChecked
  );

  const { data: eligibleRelievers, isLoading: relieversLoading } =
    useEligibleRelievers({
      enabled: canEdit && !!(editForm?.leave_type ?? request?.leave_type.id),
      leaveTypeId: editForm?.leave_type ?? request?.leave_type.id,
    });
  const { data: draftResolution } = useLeavePolicyResolution(
    { leave_type: editForm?.leave_type ?? request?.leave_type.id ?? "" },
    { enabled: canEdit && !!(editForm?.leave_type ?? request?.leave_type.id) }
  );
  const isOwner = !!request && request?.employee?.id === user?.id;

  const isPending = (request?.status as string | undefined)?.startsWith("PENDING");
  const { canApprove, canReject } = canUserActOnLeaveRequest(user, request);
  const showApproverActions =
    !!request && !!isPending && canApprove && canReject && !isOwner;
  const canOwnerCancel =
    !!request &&
    isOwner &&
    ([
      "DRAFT",
      "PENDING_TEAM_LEAD",
      "PENDING_SUPERVISOR",
      "PENDING_MANAGER",
    ] as LeaveStatus[]).includes(
      request.status as LeaveStatus
    );

  const saveAndSubmitMutation = useMutation({
    mutationFn: async ({
      patch,
      submit,
    }: {
      patch?: Partial<LeaveRequestCreatePayload>;
      submit: LeaveRequestCreatePayload;
    }) => {
      if (patch) {
        await apiPatch<LeaveRequest>(`leave-requests/${id}`, patch);
      }
      return apiPost<LeaveRequest>(`leave-requests/${id}/submit/`, submit);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leave-request", id] });
      queryClient.invalidateQueries({ queryKey: ["leave-request-logs", id] });
      queryClient.invalidateQueries({ queryKey: ["leave-requests"] });
      queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      setEditForm(null);
      setEditError(null);
      setCoverPersonError(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        const d = err.data as Record<string, unknown>;
        const coverErr = extractFieldError(d, "cover_person");
        setCoverPersonError(coverErr);
        const msg =
          coverErr ??
          (Array.isArray(d?.detail) ? d.detail[0] : d?.detail) ??
          (typeof d?.detail === "string" ? d.detail : null) ??
          err.message;
        setEditError(coverErr ? null : (msg as string));
      } else {
        setEditError("Something went wrong. Please try again.");
      }
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: Partial<LeaveRequestCreatePayload>) =>
      apiPatch<LeaveRequest>(`leave-requests/${id}`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leave-request", id] });
      setEditForm(null);
      setEditError(null);
      setCoverPersonError(null);
    },
    onError: (err) => {
      if (err instanceof ApiError) {
        const d = err.data as Record<string, unknown>;
        const coverErr = extractFieldError(d, "cover_person");
        setCoverPersonError(coverErr);
        const msg =
          coverErr ??
          (Array.isArray(d?.detail) ? d.detail[0] : d?.detail) ??
          (typeof d?.detail === "string" ? d.detail : null) ??
          err.message;
        setEditError(coverErr ? null : (msg as string));
      } else {
        setEditError("Something went wrong. Please try again.");
      }
    },
  });

  const approveMutation = useMutation({
    mutationFn: (payload: { comment?: string }) =>
      apiPost<LeaveRequest>(`leave-requests/${id}/approve`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leave-request", id] });
      queryClient.invalidateQueries({ queryKey: ["leave-request-logs", id] });
      queryClient.invalidateQueries({ queryKey: ["leave-requests"] });
      queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      setApprovalModal(null);
      setEditError(null);
    },
    onError: (err) => {
      setEditError(err instanceof ApiError ? err.message : "Failed to approve.");
    },
  });

  const approveAllowance = useApproveLeaveAllowance();
  const declineAllowance = useDeclineLeaveAllowance();

  const rejectMutation = useMutation({
    mutationFn: (payload: { comment: string }) =>
      apiPost<LeaveRequest>(`leave-requests/${id}/reject`, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leave-request", id] });
      queryClient.invalidateQueries({ queryKey: ["leave-request-logs", id] });
      queryClient.invalidateQueries({ queryKey: ["leave-requests"] });
      queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      setApprovalModal(null);
      setEditError(null);
    },
    onError: (err) => {
      setEditError(err instanceof ApiError ? err.message : "Failed to reject.");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (comment?: string) => cancelLeaveRequest(id, comment),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leave-request", id] });
      queryClient.invalidateQueries({ queryKey: ["leave-request-logs", id] });
      queryClient.invalidateQueries({ queryKey: ["leave-requests"] });
      queryClient.invalidateQueries({ queryKey: ["leave-balances"] });
      setEditError(null);
      setHrCancelOpen(false);
      setHrCancelComment("");
    },
    onError: (err) => {
      setEditError(err instanceof ApiError ? err.message : "Failed to cancel.");
    },
  });

  const editReconciledMutation = useEditReconciledLeave(id);

  const { data: logsRaw } = useQuery({
    queryKey: ["leave-request-logs", id],
    queryFn: () =>
      apiGet<LeaveApprovalLog[] | { results: LeaveApprovalLog[] }>(
        `leave-requests/${id}/logs`
      ),
    enabled: !!request,
  });

  const logs: LeaveApprovalLog[] = Array.isArray(logsRaw)
    ? logsRaw
    : (logsRaw as { results: LeaveApprovalLog[] })?.results ?? [];

  if (requestLoading) {
    return (
      <div className="flex items-center justify-center p-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (requestError || !request) {
    return (
      <div className="mx-auto max-w-7xl space-y-4">
        <Link
          href="/leave/history"
          className="flex items-center gap-1 text-sm text-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to History
        </Link>
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8 text-destructive" />
          <p className="mt-2 text-sm text-destructive">
            Failed to load leave request. It may not exist or you may not have
            permission to view it.
          </p>
        </div>
      </div>
    );
  }

  const employeeName = `${request.employee.first_name} ${request.employee.last_name}`;
  const isReconciled = isReconciledRequest(request);
  const isHr = hasRole(user, "HR");
  const canHrEditReconciled =
    isHr && isReconciled && request.status === "APPROVED";
  const canHrCancelApproved =
    isHr && request.status === "APPROVED";
  const allowanceDecision = canDecideLeaveAllowance(user, request);

  const baseForm = {
    leave_type: request.leave_type.id,
    start_date: request.start_date,
    end_date: request.end_date,
    reason: request.reason ?? "",
    cover_person: extractCoverPersonId(request.cover_person),
  };
  const formValues = editForm ?? baseForm;

  const selectedLeaveType =
    leaveTypes.find((t) => t.id === formValues.leave_type) ?? request.leave_type;
  const sickSelected = isSickLeaveType(selectedLeaveType);
  const emergencyChecked = sickSelected && (emergencyOverride ?? request.is_emergency);
  const draftRequiresFile =
    !!draftResolution?.resolved_policy?.requires_attachment && !emergencyChecked;
  const relieverRequired = isRelieverRequired({
    relieverRequired: draftResolution?.resolved_policy?.reliever_required,
    isEmergency: (emergencyOverride ?? request.is_emergency) && !sickSelected,
    user,
  });
  const showRelieverField = shouldShowRelieverField({
    relieverRequired,
    coverPersonId: formValues.cover_person,
  });

  const canSubmit =
    canEdit &&
    formValues.leave_type &&
    formValues.start_date &&
    formValues.end_date &&
    (!relieverRequired || !!formValues.cover_person) &&
    (!draftRequiresFile || attachments.length > 0);
  const canAddAttachment =
    isHr ||
    (isOwner && request.status === "DRAFT") ||
    (isOwner &&
      PENDING_STATUSES.includes(request.status) &&
      request.is_emergency &&
      isSickLeaveType(request.leave_type));
  const canDeleteAttachment = isOwner && request.status === "DRAFT";

  const coverPersonDisplay =
    request.cover_person && typeof request.cover_person === "object"
      ? formatRelieverName(request.cover_person)
      : null;
  const relieverRequiredForDisplay = isRelieverRequiredByPolicy({
    relieverRequired: request.cover_person ? true : draftResolution?.resolved_policy?.reliever_required,
    isEmergency: request.is_emergency,
  });

  function handleStartEdit() {
    if (!request) return;
    setEditForm({
      leave_type: request.leave_type.id,
      start_date: request.start_date,
      end_date: request.end_date,
      reason: request.reason ?? "",
      cover_person: extractCoverPersonId(request.cover_person),
    });
    setEditError(null);
    setCoverPersonError(null);
  }

  function handleSaveEdits() {
    if (!editForm || !request) return;
    setEditError(null);
    setCoverPersonError(null);
    updateMutation.mutate({
      leave_type: editForm.leave_type,
      start_date: editForm.start_date,
      end_date: editForm.end_date,
      reason: editForm.reason,
      is_emergency: emergencyChecked,
      ...(editForm.cover_person
        ? { cover_person: editForm.cover_person }
        : {}),
      ...leaveAllowancePayload(allowanceOffer, allowanceChecked),
    });
  }

  function buildDraftPayload(
    values: typeof baseForm,
    isEmergency: boolean
  ): LeaveRequestCreatePayload {
    return {
      leave_type: values.leave_type,
      start_date: values.start_date,
      end_date: values.end_date,
      reason: values.reason,
      is_emergency: isEmergency,
      ...(values.cover_person ? { cover_person: values.cover_person } : {}),
      ...leaveAllowancePayload(allowanceOffer, allowanceChecked),
    };
  }

  function handleSubmitDraft() {
    if (!request) return;
    setEditError(null);
    setCoverPersonError(null);
    const payload = buildDraftPayload(formValues, emergencyChecked);
    const emergencyChanged = emergencyChecked !== request.is_emergency;
    const allowanceWrite = leaveAllowancePayload(allowanceOffer, allowanceChecked);
    const allowanceChanged =
      "request_leave_allowance" in allowanceWrite &&
      allowanceWrite.request_leave_allowance !== !!request.request_leave_allowance;
    saveAndSubmitMutation.mutate({
      submit: payload,
      patch: editForm || emergencyChanged || allowanceChanged ? payload : undefined,
    });
  }

  function handleAllowanceConfirm(comment: string) {
    if (!request || !allowanceDialog) return;
    if (allowanceDialog === "approve") {
      approveAllowance.mutate(request.id, {
        onSuccess: () => {
          setAllowanceDialog(null);
          setEditError(null);
        },
        onError: (err) => {
          setEditError(
            err instanceof ApiError ? err.message : "Failed to approve the leave allowance."
          );
        },
      });
      return;
    }
    const reason = comment.trim();
    if (!reason) return;
    declineAllowance.mutate(
      { id: request.id, comment: reason },
      {
        onSuccess: () => {
          setAllowanceDialog(null);
          setEditError(null);
        },
        onError: (err) => {
          setEditError(
            err instanceof ApiError ? err.message : "Failed to decline the leave allowance."
          );
        },
      }
    );
  }

  async function handleUploadFiles(list: FileList | null) {
    const next = filterLeaveAttachmentFiles(list ?? []);
    if (!next.files.length) {
      setAttachmentError(next.error || "Choose a PDF, JPG, PNG, or WEBP file.");
      return;
    }
    const room = LEAVE_ATTACHMENT_MAX_FILES - attachments.length;
    if (room <= 0) {
      setAttachmentError("You can attach up to 5 files.");
      return;
    }
    setAttachmentError(next.error);
    setAttachmentBusy(true);
    try {
      for (const file of next.files.slice(0, room)) {
        await uploadLeaveAttachment(id, file);
      }
      await queryClient.invalidateQueries({ queryKey: ["leave-attachments", id] });
    } catch (err) {
      setAttachmentError(err instanceof ApiError ? err.message : "Upload failed.");
    } finally {
      setAttachmentBusy(false);
    }
  }

  async function handleDeleteAttachment(attachmentId: string) {
    setAttachmentBusy(true);
    setAttachmentError(null);
    try {
      await deleteLeaveAttachment(id, attachmentId);
      await queryClient.invalidateQueries({ queryKey: ["leave-attachments", id] });
    } catch (err) {
      setAttachmentError(err instanceof ApiError ? err.message : "Could not remove the file.");
    } finally {
      setAttachmentBusy(false);
    }
  }

  async function handleOpenAttachment(
    attachmentId: string,
    disposition: "inline" | "attachment",
    filename: string
  ) {
    setAttachmentError(null);
    try {
      await openLeaveAttachment(id, attachmentId, disposition, filename);
    } catch (err) {
      setAttachmentError(err instanceof ApiError ? err.message : "Could not open the document.");
    }
  }

  function handleOpenHrEdit() {
    if (!request) return;
    setHrEditForm({
      leave_type: request.leave_type.id,
      start_date: request.start_date,
      end_date: request.end_date,
      reason: request.reason ?? "",
      cover_person_id: extractCoverPersonId(request.cover_person) || null,
      edit_note: "",
      allow_insufficient_balance: false,
    });
    setHrEditError(null);
    setHrEditOpen(true);
  }

  function handleHrEditSave() {
    if (!hrEditForm) return;
    setHrEditError(null);
    editReconciledMutation.mutate(
      {
        leave_type: hrEditForm.leave_type,
        start_date: hrEditForm.start_date,
        end_date: hrEditForm.end_date,
        reason: hrEditForm.reason,
        cover_person: hrEditForm.cover_person_id || null,
        edit_note: hrEditForm.edit_note?.trim() || undefined,
        allow_insufficient_balance: hrEditForm.allow_insufficient_balance,
      },
      {
        onSuccess: () => {
          setHrEditOpen(false);
          setHrEditForm(null);
        },
        onError: (err) => {
          setHrEditError(
            err instanceof ApiError ? err.message : "Failed to update."
          );
        },
      }
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm" aria-label="Breadcrumb">
        <Link href="/leave" className="text-primary hover:underline">
          Leave Management
        </Link>
        <span className="text-muted-foreground">/</span>
        <Link href="/leave/history" className="text-primary hover:underline">
          History
        </Link>
        <span className="text-muted-foreground">/</span>
        <span className="font-medium text-foreground">Request Detail</span>
      </nav>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">
            {request.leave_type.name}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isReconciled
              ? `Reconciled leave for ${employeeName}`
              : `Submitted by ${employeeName} on ${formatDate(request.created_at)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge
            status={request.status}
            className="text-sm px-3 py-1"
          />
          {isReconciled && <ReconciledBadge className="text-sm px-3 py-1" />}
          {showApproverActions && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setApprovalModal({ action: "approve" })}
                className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-green-700"
              >
                Approve
              </button>
              <button
                onClick={() => setApprovalModal({ action: "reject" })}
                className="rounded-lg bg-destructive px-3 py-1.5 text-sm font-semibold text-destructive-foreground transition hover:opacity-90"
              >
                Reject
              </button>
            </div>
          )}
          {canOwnerCancel && (
            <button
              onClick={() => cancelMutation.mutate(undefined)}
              disabled={cancelMutation.isPending}
              className="flex items-center gap-2 rounded-lg border border-destructive px-3 py-1.5 text-sm font-medium text-destructive transition hover:bg-destructive/10 disabled:opacity-50"
            >
              {cancelMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Cancel request
            </button>
          )}
          {canHrEditReconciled && (
            <button
              onClick={handleOpenHrEdit}
              className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm font-medium transition hover:bg-muted"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit reconciled leave
            </button>
          )}
          {canHrCancelApproved && (
            <button
              onClick={() => setHrCancelOpen(true)}
              disabled={cancelMutation.isPending}
              className="flex items-center gap-2 rounded-lg border border-destructive px-3 py-1.5 text-sm font-medium text-destructive transition hover:bg-destructive/10 disabled:opacity-50"
            >
              Cancel leave
            </button>
          )}
          {allowanceDecision.canApprove ? (
            <button
              type="button"
              onClick={() => setAllowanceDialog("approve")}
              disabled={approveAllowance.isPending}
              className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-green-700 disabled:opacity-50"
            >
              Approve allowance
            </button>
          ) : null}
          {allowanceDecision.canDecline ? (
            <button
              type="button"
              onClick={() => setAllowanceDialog("decline")}
              disabled={declineAllowance.isPending}
              className="rounded-lg bg-destructive px-3 py-1.5 text-sm font-semibold text-destructive-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              Decline allowance
            </button>
          ) : null}
          {canEdit && !editForm && (
            <>
              <button
                onClick={handleStartEdit}
                className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium transition hover:bg-muted"
              >
                Edit draft
              </button>
              <button
                onClick={handleSubmitDraft}
                disabled={!canSubmit || saveAndSubmitMutation.isPending}
                className="flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saveAndSubmitMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Submit for approval
              </button>
            </>
          )}
        </div>
      </div>

      {allowanceDialog && (
        <LeaveAllowanceDecisionDialog
          action={allowanceDialog}
          employeeName={employeeName}
          onClose={() => setAllowanceDialog(null)}
          onConfirm={handleAllowanceConfirm}
          isPending={approveAllowance.isPending || declineAllowance.isPending}
        />
      )}

      {approvalModal && (
        <ApproverConfirmModal
          action={approvalModal.action}
          request={request}
          onClose={() => setApprovalModal(null)}
          onConfirm={(comment) => {
            if (approvalModal.action === "approve") {
              approveMutation.mutate({ comment: comment || undefined });
              return;
            }
            rejectMutation.mutate({ comment });
          }}
          isPending={approveMutation.isPending || rejectMutation.isPending}
        />
      )}

      {editError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {editError}
        </div>
      )}

      {isReconciled && <ReconciledBanner request={request} />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Detail card */}
        <div className="lg:col-span-2 space-y-6">
          <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
            <h2 className="text-base font-semibold text-foreground mb-4">
              {editForm ? "Edit draft" : "Request Details"}
            </h2>

            {editForm ? (
              <div className="space-y-4">
                <div>
                  <FieldLabel htmlFor={`leave-edit-type-${id}`}>
                    Leave Type
                  </FieldLabel>
                  <select
                    id={`leave-edit-type-${id}`}
                    value={editForm.leave_type}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setEditForm((f) => {
                        if (!f) return null;
                        const nextType = leaveTypes.find((t) => t.id === nextId) ?? request.leave_type;
                        const nextRelieverRequired = isRelieverRequired({
                          relieverRequired: draftResolution?.resolved_policy?.reliever_required,
                          isEmergency:
                            (emergencyOverride ?? request.is_emergency) &&
                            !isSickLeaveType(nextType),
                          user,
                        });
                        return {
                          ...f,
                          leave_type: nextId,
                          cover_person: nextRelieverRequired ? f.cover_person : "",
                        };
                      });
                      setCoverPersonError(null);
                    }}
                    className={stitchSelectClass}
                  >
                    {leaveTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                {deptId ? (
                  <RelieverField
                    id={`leave-edit-cover-${id}`}
                    value={editForm.cover_person}
                    onChange={(next) => {
                      setEditForm((f) =>
                        f ? { ...f, cover_person: next } : null
                      );
                      setCoverPersonError(null);
                    }}
                    relieverRequired={relieverRequired}
                    showField={showRelieverField}
                    relievers={eligibleRelievers?.relievers ?? []}
                    eligibleData={eligibleRelievers}
                    isLoading={relieversLoading}
                    error={coverPersonError}
                  />
                ) : (
                  <p className="text-body-md text-on-surface-variant">
                    Reliever selection requires an org assignment. Contact HR if
                    this looks wrong.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <FieldLabel htmlFor={`leave-edit-start-${id}`}>
                      Start Date
                    </FieldLabel>
                    <input
                      id={`leave-edit-start-${id}`}
                      type="date"
                      value={editForm.start_date}
                      onChange={(e) =>
                        setEditForm((f) =>
                          f ? { ...f, start_date: e.target.value } : null
                        )
                      }
                      className={stitchFieldClass}
                    />
                  </div>
                  <div>
                    <FieldLabel htmlFor={`leave-edit-end-${id}`}>
                      End Date
                    </FieldLabel>
                    <input
                      id={`leave-edit-end-${id}`}
                      type="date"
                      value={editForm.end_date}
                      min={editForm.start_date}
                      onChange={(e) =>
                        setEditForm((f) =>
                          f ? { ...f, end_date: e.target.value } : null
                        )
                      }
                    className={stitchFieldClass}
                  />
                  </div>
                </div>
                <LeaveAllowanceCheckbox
                  id={`leave-edit-allowance-${id}`}
                  visible={allowanceOffer.eligible}
                  minDays={allowanceOffer.minDays}
                  checked={allowanceChecked}
                  onCheckedChange={setAllowanceChecked}
                />
                <div>
                  <FieldLabel htmlFor={`leave-edit-reason-${id}`} optional>
                    Reason
                  </FieldLabel>
                  <textarea
                    id={`leave-edit-reason-${id}`}
                    rows={3}
                    value={editForm.reason}
                    onChange={(e) =>
                      setEditForm((f) =>
                        f ? { ...f, reason: e.target.value } : null
                      )
                    }
                    className={stitchTextareaClass}
                    placeholder="Reason for leave..."
                  />
                </div>
                {sickSelected && (
                  <label className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-4">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={emergencyChecked}
                      onChange={(e) => setEmergencyOverride(e.target.checked)}
                    />
                    <span className="text-sm">
                      <span className="font-medium text-foreground">This is an emergency</span>
                      <span className="block text-xs text-muted-foreground">
                        Emergency sick leave can be submitted without a document.
                        You can add the document while the request is still pending.
                      </span>
                    </span>
                  </label>
                )}
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditForm(null)}
                    className="rounded-lg border border-border px-4 py-2 text-sm font-medium transition hover:bg-muted"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdits}
                    disabled={
                      updateMutation.isPending || saveAndSubmitMutation.isPending
                    }
                    className="flex items-center gap-2 rounded-lg border border-primary bg-primary/5 px-4 py-2 text-sm font-medium text-primary transition hover:bg-primary/10 disabled:opacity-50"
                  >
                    {updateMutation.isPending && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Save changes
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitDraft}
                    disabled={!canSubmit || saveAndSubmitMutation.isPending}
                    className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saveAndSubmitMutation.isPending && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Submit for approval
                  </button>
                </div>
              </div>
            ) : (
            <>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <dt className="text-xs text-muted-foreground">Employee</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {employeeName}
                  </dd>
                  <dd className="text-xs text-muted-foreground">
                    {request.employee.email}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <dt className="text-xs text-muted-foreground">Leave Type</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {request.leave_type.name}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <User className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <dt className="text-xs text-muted-foreground">Reliever</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {coverPersonDisplay ??
                      (!relieverRequiredForDisplay ? "Not required" : "—")}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <dt className="text-xs text-muted-foreground">Duration</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {formatDate(request.start_date)} &mdash;{" "}
                    {formatDate(request.end_date)}
                  </dd>
                  <dd className="text-xs text-muted-foreground">
                    {formatLeaveDays(request.total_working_days)} working day
                    {Number(request.total_working_days) !== 1 ? "s" : ""}
                    {request.is_half_day
                      ? ` (half-day ${request.half_day_period || ""})`
                      : ""}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div>
                  <dt className="text-xs text-muted-foreground">Submitted</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {formatTimestamp(request.created_at)}
                  </dd>
                </div>
              </div>
            </dl>

            {canEdit && !editForm && sickSelected && (
              <label className="mt-4 flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-4">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={emergencyChecked}
                  onChange={(e) => setEmergencyOverride(e.target.checked)}
                />
                <span className="text-sm">
                  <span className="font-medium text-foreground">This is an emergency</span>
                  <span className="block text-xs text-muted-foreground">
                    Emergency sick leave can be submitted without a document.
                    You can add the document while the request is still pending.
                  </span>
                </span>
              </label>
            )}

            {request.is_emergency && (
              <div className="mt-4 flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                This is marked as an emergency leave request.
              </div>
            )}

            {canEdit && allowanceOffer.eligible ? (
              <div className="mt-4">
                <LeaveAllowanceCheckbox
                  id={`leave-view-allowance-${id}`}
                  visible
                  minDays={allowanceOffer.minDays}
                  checked={allowanceChecked}
                  onCheckedChange={setAllowanceChecked}
                />
              </div>
            ) : null}
            {canEdit ? null : (
              <LeaveAllowanceStatus
                status={request.leave_allowance_status}
                note={request.leave_allowance_note}
                decidedBy={request.leave_allowance_decided_by}
                decidedAt={request.leave_allowance_decided_at}
              />
            )}

            {request.reason && (
              <div className="mt-4">
                <h3 className="text-xs font-medium text-muted-foreground mb-1">
                  Reason
                </h3>
                <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm text-foreground">
                  {request.reason}
                </p>
              </div>
            )}
            <CalculationSnapshotCard
              policyId={request.policy}
              policyVersion={request.policy_version}
              snapshot={request.calculation_snapshot}
              totalWorkingDays={request.total_working_days}
              isHalfDay={request.is_half_day}
              halfDayPeriod={request.half_day_period}
            />
            </>
            )}
            <div className="mt-6 border-t border-border pt-4">
              <h3 className="text-xs font-medium text-muted-foreground mb-2">
                Supporting documents
              </h3>
              {attachments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No supporting documents.</p>
              ) : (
                <ul className="space-y-2">
                  {attachments.map((file) => (
                    <li
                      key={file.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {file.original_filename}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatFileSize(file.size)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenAttachment(file.id, "inline", file.original_filename)
                          }
                          className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenAttachment(file.id, "attachment", file.original_filename)
                          }
                          className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted"
                        >
                          Download
                        </button>
                        {canDeleteAttachment && (
                          <button
                            type="button"
                            disabled={attachmentBusy}
                            onClick={() => handleDeleteAttachment(file.id)}
                            className="rounded-lg border border-destructive px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {canAddAttachment && (
                <div className="mt-3">
                  <input
                    type="file"
                    accept={LEAVE_ATTACHMENT_ACCEPT}
                    multiple
                    disabled={attachmentBusy}
                    onChange={(e) => {
                      void handleUploadFiles(e.target.files);
                      e.target.value = "";
                    }}
                    className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-foreground"
                  />
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    PDF, JPG, PNG, or WEBP. Up to {LEAVE_ATTACHMENT_MAX_FILES} files, 5 MB each.
                    {draftRequiresFile ? " This leave type requires at least one document." : ""}
                  </p>
                </div>
              )}
              {attachmentError && (
                <p className="mt-2 text-xs text-destructive">{attachmentError}</p>
              )}
            </div>
          </div>

          <EmployeeLeaveContext
            employeeId={request.employee.id}
            employeeName={employeeName}
            currentRequestId={id}
            viewer={user}
            isOwner={isOwner}
          />
        </div>

        <div className="space-y-4">
          <ApprovalChain
            title="Approval Timeline"
            steps={buildApprovalSteps(request.status, request.workflow_snapshot)}
          />
          {logs.length > 0 && (
            <div className={cn(stitchCardClass, "p-5")}>
              <h3 className="mb-4 text-title-sm font-semibold text-on-surface">
                Activity Log
              </h3>
              <ol className="space-y-3">
                {logs.map((log) => {
                  const actorName = log.actor
                    ? `${log.actor.first_name} ${log.actor.last_name}`
                    : "System";
                  return (
                    <li
                      key={log.id}
                      className="flex gap-3 border-b border-outline-variant/50 pb-3 last:border-0 last:pb-0"
                    >
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface-container-low">
                        {getActionIcon(log.action)}
                      </div>
                      <div>
                        <p className="text-body-md font-medium text-on-surface">
                          {approvalLogTitle(log)}
                        </p>
                        <p className="text-label-md text-on-surface-variant">
                          by {actorName} &middot; {formatTimestamp(log.timestamp)}
                        </p>
                        {log.comment && (
                          <p className="mt-1 rounded-lg bg-surface-container-low px-2 py-1 text-label-md text-on-surface-variant">
                            &ldquo;{log.comment}&rdquo;
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      </div>

      {hrEditOpen && hrEditForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => setHrEditOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-xl space-y-4">
            <h2 className="text-lg font-semibold text-foreground">
              Edit reconciled leave
            </h2>
            {hrEditError && (
              <p className="text-sm text-destructive">{hrEditError}</p>
            )}
            <div>
              <FieldLabel htmlFor={`hr-edit-type-${id}`}>Leave type</FieldLabel>
              <select
                id={`hr-edit-type-${id}`}
                value={hrEditForm.leave_type ?? ""}
                onChange={(e) =>
                  setHrEditForm((f) =>
                    f ? { ...f, leave_type: e.target.value } : null
                  )
                }
                className={stitchSelectClass}
              >
                {leaveTypes.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <FieldLabel htmlFor={`hr-edit-start-${id}`}>Start</FieldLabel>
                <input
                  id={`hr-edit-start-${id}`}
                  type="date"
                  value={hrEditForm.start_date ?? ""}
                  onChange={(e) =>
                    setHrEditForm((f) =>
                      f ? { ...f, start_date: e.target.value } : null
                    )
                  }
                  className={stitchFieldClass}
                />
              </div>
              <div>
                <FieldLabel htmlFor={`hr-edit-end-${id}`}>End</FieldLabel>
                <input
                  id={`hr-edit-end-${id}`}
                  type="date"
                  value={hrEditForm.end_date ?? ""}
                  min={hrEditForm.start_date ?? undefined}
                  onChange={(e) =>
                    setHrEditForm((f) =>
                      f ? { ...f, end_date: e.target.value } : null
                    )
                  }
                  className={stitchFieldClass}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor={`hr-edit-reason-${id}`} optional>Reason</FieldLabel>
              <textarea
                id={`hr-edit-reason-${id}`}
                rows={2}
                value={hrEditForm.reason ?? ""}
                onChange={(e) =>
                  setHrEditForm((f) =>
                    f ? { ...f, reason: e.target.value } : null
                  )
                }
                className={stitchTextareaClass}
              />
            </div>
            <UserSearchField
              label="Cover person"
              value={hrEditForm.cover_person_id}
              onChange={(uid) =>
                setHrEditForm((f) =>
                  f ? { ...f, cover_person_id: uid } : null
                )
              }
              optional
            />
            <div>
              <FieldLabel htmlFor={`hr-edit-note-${id}`}>Edit note</FieldLabel>
              <textarea
                id={`hr-edit-note-${id}`}
                rows={2}
                value={hrEditForm.edit_note ?? ""}
                onChange={(e) =>
                  setHrEditForm((f) =>
                    f ? { ...f, edit_note: e.target.value } : null
                  )
                }
                placeholder="Reason for this correction…"
                className={stitchTextareaClass}
              />
            </div>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={hrEditForm.allow_insufficient_balance ?? false}
                onChange={(e) =>
                  setHrEditForm((f) =>
                    f
                      ? { ...f, allow_insufficient_balance: e.target.checked }
                      : null
                  )
                }
                className="mt-1"
              />
              <span className="text-sm text-muted-foreground">
                Allow insufficient balance (may result in negative remaining)
              </span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setHrEditOpen(false)}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleHrEditSave}
                disabled={editReconciledMutation.isPending}
                className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {editReconciledMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}

      {hrCancelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="absolute inset-0 bg-black/30 backdrop-blur-sm"
            onClick={() => setHrCancelOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-foreground">
              Cancel approved leave?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              This will restore the employee&apos;s leave balance for the deducted
              days.
            </p>
            <div className="mt-4">
              <FieldLabel htmlFor={`hr-cancel-comment-${id}`} optional>
                Comment
              </FieldLabel>
              <textarea
                id={`hr-cancel-comment-${id}`}
                rows={2}
                value={hrCancelComment}
                onChange={(e) => setHrCancelComment(e.target.value)}
                placeholder="e.g. Recorded in error"
                className={stitchTextareaClass}
              />
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setHrCancelOpen(false)}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
              >
                Keep leave
              </button>
              <button
                onClick={() =>
                  cancelMutation.mutate(hrCancelComment.trim() || undefined)
                }
                disabled={cancelMutation.isPending}
                className="flex items-center gap-2 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground disabled:opacity-50"
              >
                {cancelMutation.isPending && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Cancel leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
