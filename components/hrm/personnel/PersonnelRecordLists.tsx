"use client";

import { useId, useState } from "react";
import { Loader2, Pencil, Plus, Save } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import {
  openCertificationFile,
  openPersonnelDocument,
  openQualificationFile,
  useCertifications,
  useCreateCertification,
  useCreateQualification,
  useDeleteCertification,
  useDeleteCertificationFile,
  useDeletePersonnelDocument,
  useDeleteQualification,
  useDeleteQualificationFile,
  usePersonnelDocuments,
  useQualifications,
  useUpdateCertification,
  useUpdateQualification,
  useUploadCertificationFile,
  useUploadPersonnelDocument,
  useUploadQualificationFile,
} from "@/lib/api/personnel-documents";
import { stitchCardClass } from "@/lib/design/field-styles";
import {
  PERSONNEL_FILE_ACCEPT,
  PERSONNEL_IMAGE_ACCEPT,
  PERSONNEL_LIST_CAP,
  personnelFileRejection,
  personnelImageRejection,
} from "@/lib/personnel/documents";
import { formatPersonnelDate, parsePersonnelFieldErrors, personnelFieldClass } from "@/lib/personnel/form";
import type {
  CertificationRecord,
  PersonnelDocumentCategory,
  PersonnelDocumentRecord,
  PersonnelFileDisposition,
  PersonnelFileMeta,
  QualificationRecord,
} from "@/lib/types/personnel-documents";
import { cn } from "@/lib/utils";

type Draft = Record<string, string>;

type RowField = {
  key: string;
  label: string;
  kind?: "text" | "date";
};

type ConfirmState = { kind: "row" | "file"; id: string } | null;

type EditorState = { id: string | null; draft: Draft } | null;

const quietButton =
  "inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60";

const dangerButton =
  "inline-flex items-center gap-1.5 rounded-lg border border-destructive px-2.5 py-1 text-xs font-medium text-destructive transition hover:bg-destructive/10 focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60";

const addButton =
  "inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition hover:bg-muted focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60";

function errorText(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function formatFileSize(size: number) {
  if (!Number.isFinite(size) || size < 0) return "";
  if (size < 1024) return `${Math.round(size)} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function joinDetails(parts: Array<string | null | undefined>): string | null {
  const text = parts
    .map((part) => (part ?? "").trim())
    .filter(Boolean)
    .join(" · ");
  return text || null;
}

function formatDateRange(start: string | null, end: string | null): string | null {
  if (!start && !end) return null;
  const left = start ? formatPersonnelDate(start) : "—";
  const right = end ? formatPersonnelDate(end) : "—";
  return `${left} – ${right}`;
}

function RecordSection({
  id,
  title,
  description,
  action,
  children,
}: {
  id: string;
  title: string;
  description: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={cn(stitchCardClass, "scroll-mt-36 p-6")} aria-labelledby={id}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={id} className="scroll-mt-36 text-base font-semibold text-foreground">
            {title}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">{description}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  id,
  error,
  children,
  className,
}: {
  label: string;
  id: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-xs font-medium text-muted-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1 text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function FilePickerButton({
  id,
  label,
  accept = PERSONNEL_FILE_ACCEPT,
  disabled,
  onFile,
}: {
  id?: string;
  label: string;
  accept?: string;
  disabled?: boolean;
  onFile: (file: File) => void;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(quietButton, "cursor-pointer", disabled && "pointer-events-none")}
    >
      {label}
      <input
        id={id}
        type="file"
        accept={accept}
        className="sr-only"
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

function ConfirmPrompt({
  message,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  message: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2">
      <p className="text-sm text-destructive">{message}</p>
      <button type="button" className={dangerButton} disabled={busy} onClick={onConfirm}>
        {confirmLabel}
      </button>
      <button type="button" className={quietButton} disabled={busy} onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}

function AttachedFileActions({
  file,
  canEdit,
  busy,
  opening,
  confirmingRemove,
  onView,
  onDownload,
  onReplace,
  onAskRemove,
  onConfirmRemove,
  onCancelRemove,
  removeMessage,
}: {
  file: PersonnelFileMeta | null;
  canEdit: boolean;
  busy: boolean;
  opening: boolean;
  confirmingRemove: boolean;
  onView: () => void;
  onDownload: () => void;
  onReplace: (file: File) => void;
  onAskRemove: () => void;
  onConfirmRemove: () => void;
  onCancelRemove: () => void;
  removeMessage: string;
}) {
  if (!file) {
    return (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <p className="text-xs text-muted-foreground">No file attached.</p>
        {canEdit ? (
          <FilePickerButton label="Attach file" disabled={busy} onFile={onReplace} />
        ) : null}
      </div>
    );
  }

  const size = formatFileSize(file.size);

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{file.original_filename}</p>
          {size ? <p className="text-xs text-muted-foreground">{size}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={quietButton} disabled={opening} onClick={onView}>
            View
          </button>
          <button type="button" className={quietButton} disabled={opening} onClick={onDownload}>
            Download
          </button>
          {canEdit ? (
            <>
              <FilePickerButton label="Replace" disabled={busy} onFile={onReplace} />
              <button type="button" className={dangerButton} disabled={busy} onClick={onAskRemove}>
                Remove file
              </button>
            </>
          ) : null}
        </div>
      </div>
      {confirmingRemove ? (
        <ConfirmPrompt
          message={removeMessage}
          confirmLabel="Remove file"
          busy={busy}
          onConfirm={onConfirmRemove}
          onCancel={onCancelRemove}
        />
      ) : null}
    </div>
  );
}

function RowEditor({
  sectionId,
  fields,
  requiredKey,
  draft,
  fieldErrors,
  busy,
  mode,
  pendingFile,
  attached,
  canEdit,
  removeMessage,
  confirmingRemove,
  opening,
  onChange,
  onPickFile,
  onView,
  onDownload,
  onReplace,
  onAskRemove,
  onConfirmRemove,
  onCancelRemove,
  onCancel,
  onSave,
}: {
  sectionId: string;
  fields: RowField[];
  requiredKey: string;
  draft: Draft;
  fieldErrors: Record<string, string>;
  busy: boolean;
  mode: "create" | "edit";
  pendingFile: File | null;
  attached: PersonnelFileMeta | null;
  canEdit: boolean;
  removeMessage: string;
  confirmingRemove: boolean;
  opening: boolean;
  onChange: (key: string, value: string) => void;
  onPickFile: (file: File | null) => void;
  onView: () => void;
  onDownload: () => void;
  onReplace: (file: File) => void;
  onAskRemove: () => void;
  onConfirmRemove: () => void;
  onCancelRemove: () => void;
  onCancel: () => void;
  onSave: () => void;
}) {
  const uid = useId();
  const creating = mode === "create";
  return (
    <form
      className="rounded-lg border border-border bg-muted/20 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const inputId = `${uid}-${field.key}`;
          return (
            <Field key={field.key} label={field.label} id={inputId} error={fieldErrors[field.key]}>
              <input
                id={inputId}
                className={personnelFieldClass}
                type={field.kind === "date" ? "date" : "text"}
                value={draft[field.key] ?? ""}
                disabled={busy}
                aria-required={field.key === requiredKey || undefined}
                aria-invalid={fieldErrors[field.key] ? true : undefined}
                onChange={(event) => onChange(field.key, event.target.value)}
              />
            </Field>
          );
        })}
        {creating ? (
          <Field label="File" id={`${sectionId}-file`} className="sm:col-span-2">
            <FilePickerButton
              id={`${sectionId}-file`}
              label={pendingFile ? "Change file" : "Choose file"}
              disabled={busy}
              onFile={onPickFile}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Optional. PDF, JPEG, PNG, or WebP, up to 5 MB.
              {pendingFile ? ` Selected: ${pendingFile.name}.` : ""}
            </p>
            {pendingFile ? (
              <button
                type="button"
                className={cn(quietButton, "mt-2")}
                disabled={busy}
                onClick={() => onPickFile(null)}
              >
                Clear selected file
              </button>
            ) : null}
          </Field>
        ) : null}
      </div>
      {creating ? null : (
        <AttachedFileActions
          file={attached}
          canEdit={canEdit}
          busy={busy}
          opening={opening}
          confirmingRemove={confirmingRemove}
          onView={onView}
          onDownload={onDownload}
          onReplace={onReplace}
          onAskRemove={onAskRemove}
          onConfirmRemove={onConfirmRemove}
          onCancelRemove={onCancelRemove}
          removeMessage={removeMessage}
        />
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className={cn(quietButton, "rounded-xl px-4 py-2 text-sm")} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-container px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
          ) : (
            <Save className="h-4 w-4" aria-hidden />
          )}
          Save
        </button>
      </div>
    </form>
  );
}

function PersonnelRowsSection<T extends { id: string; file: PersonnelFileMeta | null }>({
  sectionId,
  title,
  summary,
  emptyText,
  noun,
  deleteRowPrompt,
  removeFilePrompt,
  requiredKey,
  requiredMessage,
  fields,
  rows,
  isPending,
  isError,
  error,
  onRetry,
  canEdit,
  busy,
  heading,
  detail,
  dates,
  toDraft,
  emptyDraft,
  createRow,
  updateRow,
  deleteRow,
  uploadFile,
  deleteFile,
  openFile,
}: {
  sectionId: string;
  title: string;
  summary?: string;
  emptyText: string;
  noun: string;
  deleteRowPrompt: string;
  removeFilePrompt: string;
  requiredKey: string;
  requiredMessage: string;
  fields: RowField[];
  rows: T[];
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  canEdit: boolean;
  busy: boolean;
  heading: (row: T) => string;
  detail: (row: T) => string | null;
  dates: (row: T) => { start: string | null; end: string | null };
  toDraft: (row: T) => Draft;
  emptyDraft: Draft;
  createRow: (draft: Draft) => Promise<{ id: string } | null>;
  updateRow: (id: string, draft: Draft) => Promise<unknown>;
  deleteRow: (id: string) => Promise<unknown>;
  uploadFile: (id: string, file: File) => Promise<unknown>;
  deleteFile: (id: string) => Promise<unknown>;
  openFile: (id: string, disposition: PersonnelFileDisposition, filename: string) => Promise<void>;
}) {
  const [editor, setEditor] = useState<EditorState>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [openingKey, setOpeningKey] = useState<string | null>(null);

  const atCap = rows.length >= PERSONNEL_LIST_CAP;
  const description = summary
    ? `${summary} ${rows.length} of ${PERSONNEL_LIST_CAP}${
        canEdit && atCap ? ". This list is full." : "."
      }`
    : isPending
      ? "PDF, JPEG, PNG, or WebP, up to 5 MB."
      : `PDF, JPEG, PNG, or WebP, up to 5 MB. ${rows.length} of ${PERSONNEL_LIST_CAP}${
          canEdit && atCap ? ". This list is full." : "."
        }`;

  function startCreate() {
    if (atCap || editor) return;
    setEditor({ id: null, draft: { ...emptyDraft } });
    setPendingFile(null);
    setFieldErrors({});
    setActionError(null);
    setConfirm(null);
  }

  function startEdit(row: T) {
    setEditor({ id: row.id, draft: toDraft(row) });
    setPendingFile(null);
    setFieldErrors({});
    setActionError(null);
    setConfirm(null);
  }

  function cancelEdit() {
    setEditor(null);
    setPendingFile(null);
    setFieldErrors({});
  }

  function changeDraft(key: string, value: string) {
    setEditor((prev) => (prev ? { ...prev, draft: { ...prev.draft, [key]: value } } : prev));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function pickCreateFile(file: File | null) {
    if (!file) {
      setPendingFile(null);
      return;
    }
    const problem = personnelFileRejection(file);
    if (problem) {
      setPendingFile(null);
      setActionError(problem);
      return;
    }
    setActionError(null);
    setPendingFile(file);
  }

  async function save() {
    if (!editor) return;
    setActionError(null);
    const required = (editor.draft[requiredKey] ?? "").trim();
    if (!required) {
      setFieldErrors({ [requiredKey]: requiredMessage });
      return;
    }
    if (pendingFile) {
      const problem = personnelFileRejection(pendingFile);
      if (problem) {
        setActionError(problem);
        return;
      }
    }
    if (!editor.id && rows.length >= PERSONNEL_LIST_CAP) {
      setActionError(`You can save up to ${PERSONNEL_LIST_CAP} ${noun}.`);
      return;
    }
    try {
      let id = editor.id;
      if (!id) {
        const created = await createRow(editor.draft);
        id = created?.id ?? null;
        if (pendingFile && !id) {
          setEditor(null);
          setPendingFile(null);
          setActionError("The row was saved. Attach the file from the row.");
          return;
        }
      } else {
        await updateRow(id, editor.draft);
      }
      if (pendingFile && id) {
        try {
          await uploadFile(id, pendingFile);
        } catch (err) {
          setEditor(null);
          setPendingFile(null);
          setActionError(
            `The row was saved. The file could not be attached. ${errorText(err, "Upload failed.")}`
          );
          return;
        }
      }
      setEditor(null);
      setPendingFile(null);
      setFieldErrors({});
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        const parsed = parsePersonnelFieldErrors(err.data);
        if (Object.keys(parsed).length > 0) {
          setFieldErrors(parsed);
          setActionError(
            parsed.non_field_errors && Object.keys(parsed).length === 1
              ? parsed.non_field_errors
              : "Please fix the highlighted fields."
          );
          return;
        }
      }
      setActionError(errorText(err, "Could not save."));
    }
  }

  async function commitConfirm() {
    if (!confirm) return;
    setActionError(null);
    try {
      if (confirm.kind === "row") {
        await deleteRow(confirm.id);
        if (editor?.id === confirm.id) {
          setEditor(null);
          setPendingFile(null);
        }
      } else {
        await deleteFile(confirm.id);
      }
      setConfirm(null);
    } catch (err) {
      setActionError(
        errorText(err, confirm.kind === "row" ? "Could not delete the row." : "Could not remove the file.")
      );
    }
  }

  async function attachNow(id: string, file: File) {
    const problem = personnelFileRejection(file);
    if (problem) {
      setActionError(problem);
      return;
    }
    setActionError(null);
    try {
      await uploadFile(id, file);
    } catch (err) {
      setActionError(errorText(err, "Could not upload the file."));
    }
  }

  async function openRow(id: string, disposition: PersonnelFileDisposition, filename: string) {
    setOpeningKey(`${id}:${disposition}`);
    setActionError(null);
    try {
      await openFile(id, disposition, filename);
    } catch (err) {
      setActionError(errorText(err, "Could not open the file."));
    } finally {
      setOpeningKey(null);
    }
  }

  const banner =
    actionError ?? (isError ? errorText(error, `Could not load ${noun}.`) : null);

  function renderEditor(attached: PersonnelFileMeta | null, creating: boolean) {
    if (!editor) return null;
    return (
      <RowEditor
        sectionId={sectionId}
        fields={fields}
        requiredKey={requiredKey}
        draft={editor.draft}
        fieldErrors={fieldErrors}
        busy={busy}
        mode={creating ? "create" : "edit"}
        pendingFile={creating ? pendingFile : null}
        attached={attached}
        canEdit={canEdit}
        removeMessage={removeFilePrompt}
        confirmingRemove={
          !creating && confirm?.kind === "file" && confirm.id === editor.id
        }
        opening={openingKey !== null}
        onChange={changeDraft}
        onPickFile={pickCreateFile}
        onView={() => {
          if (!editor.id || !attached) return;
          void openRow(editor.id, "inline", attached.original_filename);
        }}
        onDownload={() => {
          if (!editor.id || !attached) return;
          void openRow(editor.id, "attachment", attached.original_filename);
        }}
        onReplace={(file) => {
          if (editor.id) void attachNow(editor.id, file);
        }}
        onAskRemove={() => {
          if (editor.id) setConfirm({ kind: "file", id: editor.id });
        }}
        onConfirmRemove={() => void commitConfirm()}
        onCancelRemove={() => setConfirm(null)}
        onCancel={cancelEdit}
        onSave={() => void save()}
      />
    );
  }

  return (
    <RecordSection
      id={sectionId}
      title={title}
      description={description}
      action={
        canEdit && !isPending && !isError ? (
          <button
            type="button"
            className={addButton}
            disabled={atCap || busy || editor !== null}
            onClick={startCreate}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add
          </button>
        ) : null
      }
    >
      {banner ? (
        <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {banner}
        </p>
      ) : null}

      {isPending ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
          Loading {noun}…
        </div>
      ) : isError ? (
        <button type="button" className={quietButton} onClick={onRetry}>
          Try again
        </button>
      ) : (
        <div className="space-y-3">
          {rows.length === 0 && editor?.id !== null ? (
            <p className="text-sm text-muted-foreground">{emptyText}</p>
          ) : null}
          {editor?.id === null ? renderEditor(null, true) : null}
          {rows.length > 0 ? (
            <ul className="space-y-3">
              {rows.map((row) =>
                editor?.id === row.id ? (
                  <li key={row.id}>{renderEditor(row.file, false)}</li>
                ) : (
                  <li key={row.id} className="rounded-lg bg-muted/40 px-3 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-medium text-foreground">
                          {heading(row)}
                        </p>
                        {detail(row) ? (
                          <p className="mt-0.5 break-words text-sm text-muted-foreground">
                            {detail(row)}
                          </p>
                        ) : null}
                        {formatDateRange(dates(row).start, dates(row).end) ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {formatDateRange(dates(row).start, dates(row).end)}
                          </p>
                        ) : null}
                      </div>
                      {canEdit ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={quietButton}
                            disabled={busy || editor !== null}
                            onClick={() => startEdit(row)}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden />
                            Edit
                          </button>
                          <button
                            type="button"
                            className={dangerButton}
                            disabled={busy}
                            onClick={() => setConfirm({ kind: "row", id: row.id })}
                          >
                            Delete
                          </button>
                        </div>
                      ) : null}
                    </div>
                    <AttachedFileActions
                      file={row.file}
                      canEdit={canEdit}
                      busy={busy}
                      opening={openingKey?.startsWith(`${row.id}:`) ?? false}
                      confirmingRemove={confirm?.kind === "file" && confirm.id === row.id}
                      onView={() =>
                        void openRow(row.id, "inline", row.file?.original_filename || "file")
                      }
                      onDownload={() =>
                        void openRow(row.id, "attachment", row.file?.original_filename || "file")
                      }
                      onReplace={(file) => void attachNow(row.id, file)}
                      onAskRemove={() => setConfirm({ kind: "file", id: row.id })}
                      onConfirmRemove={() => void commitConfirm()}
                      onCancelRemove={() => setConfirm(null)}
                      removeMessage={removeFilePrompt}
                    />
                    {confirm?.kind === "row" && confirm.id === row.id ? (
                      <ConfirmPrompt
                        message={deleteRowPrompt}
                        confirmLabel="Delete"
                        busy={busy}
                        onConfirm={() => void commitConfirm()}
                        onCancel={() => setConfirm(null)}
                      />
                    ) : null}
                  </li>
                )
              )}
            </ul>
          ) : null}
        </div>
      )}
    </RecordSection>
  );
}

const QUALIFICATION_FIELDS: RowField[] = [
  { key: "school", label: "School" },
  { key: "course", label: "Course" },
  { key: "degree", label: "Degree" },
  { key: "grade", label: "Grade" },
  { key: "start_date", label: "Start date", kind: "date" },
  { key: "end_date", label: "End date", kind: "date" },
];

const CERTIFICATION_FIELDS: RowField[] = [
  { key: "institution", label: "Institution" },
  { key: "course", label: "Course" },
  { key: "issuing_body", label: "Issuing body" },
  { key: "license_number", label: "License number" },
  { key: "start_date", label: "Start date", kind: "date" },
  { key: "end_date", label: "End date", kind: "date" },
];

const EMPTY_QUALIFICATION: Draft = {
  school: "",
  course: "",
  degree: "",
  grade: "",
  start_date: "",
  end_date: "",
};

const EMPTY_CERTIFICATION: Draft = {
  institution: "",
  course: "",
  issuing_body: "",
  license_number: "",
  start_date: "",
  end_date: "",
};

function qualificationDraft(row: QualificationRecord): Draft {
  return {
    school: row.school,
    course: row.course,
    degree: row.degree,
    grade: row.grade,
    start_date: row.start_date ?? "",
    end_date: row.end_date ?? "",
  };
}

function certificationDraft(row: CertificationRecord): Draft {
  return {
    institution: row.institution,
    course: row.course,
    issuing_body: row.issuing_body,
    license_number: row.license_number,
    start_date: row.start_date ?? "",
    end_date: row.end_date ?? "",
  };
}

function QualificationSection({ userId, canEdit }: { userId: string; canEdit: boolean }) {
  const query = useQualifications(userId);
  const create = useCreateQualification(userId);
  const update = useUpdateQualification(userId);
  const remove = useDeleteQualification(userId);
  const upload = useUploadQualificationFile(userId);
  const removeFile = useDeleteQualificationFile(userId);
  const busy =
    create.isPending ||
    update.isPending ||
    remove.isPending ||
    upload.isPending ||
    removeFile.isPending;

  return (
    <PersonnelRowsSection
      sectionId="section-qualifications"
      title="School certificates / statements of result"
      summary="Add each school and attach the certificate or statement of result. PDF, JPEG, PNG, or WebP, up to 5 MB."
      emptyText="There are no school certificates yet."
      noun="qualifications"
      deleteRowPrompt="Delete this qualification? The row and its file will be removed."
      removeFilePrompt="Remove this file? The qualification will stay."
      requiredKey="school"
      requiredMessage="School is required."
      fields={QUALIFICATION_FIELDS}
      rows={query.data ?? []}
      isPending={query.isPending}
      isError={query.isError}
      error={query.error}
      onRetry={() => {
        void query.refetch();
      }}
      canEdit={canEdit}
      busy={busy}
      heading={(row) => row.school.trim() || "School not provided"}
      detail={(row) => joinDetails([row.course, row.degree, row.grade])}
      dates={(row) => ({ start: row.start_date, end: row.end_date })}
      toDraft={qualificationDraft}
      emptyDraft={EMPTY_QUALIFICATION}
      createRow={(draft) =>
        create.mutateAsync({
          school: draft.school.trim(),
          course: draft.course.trim(),
          degree: draft.degree.trim(),
          grade: draft.grade.trim(),
          start_date: draft.start_date || null,
          end_date: draft.end_date || null,
        })
      }
      updateRow={(id, draft) =>
        update.mutateAsync({
          id,
          body: {
            school: draft.school.trim(),
            course: draft.course.trim(),
            degree: draft.degree.trim(),
            grade: draft.grade.trim(),
            start_date: draft.start_date || null,
            end_date: draft.end_date || null,
          },
        })
      }
      deleteRow={(id) => remove.mutateAsync(id)}
      uploadFile={(id, file) => upload.mutateAsync({ id, file })}
      deleteFile={(id) => removeFile.mutateAsync(id)}
      openFile={(id, disposition, filename) =>
        openQualificationFile(userId, id, disposition, filename)
      }
    />
  );
}

function CertificationSection({ userId, canEdit }: { userId: string; canEdit: boolean }) {
  const query = useCertifications(userId);
  const create = useCreateCertification(userId);
  const update = useUpdateCertification(userId);
  const remove = useDeleteCertification(userId);
  const upload = useUploadCertificationFile(userId);
  const removeFile = useDeleteCertificationFile(userId);
  const busy =
    create.isPending ||
    update.isPending ||
    remove.isPending ||
    upload.isPending ||
    removeFile.isPending;

  return (
    <PersonnelRowsSection
      sectionId="section-certifications"
      title="Other certificates and certifications"
      summary="Professional certificates and licences. PDF, JPEG, PNG, or WebP, up to 5 MB."
      emptyText="There are no other certificates yet."
      noun="certifications"
      deleteRowPrompt="Delete this certification? The row and its file will be removed."
      removeFilePrompt="Remove this file? The certification will stay."
      requiredKey="institution"
      requiredMessage="Institution is required."
      fields={CERTIFICATION_FIELDS}
      rows={query.data ?? []}
      isPending={query.isPending}
      isError={query.isError}
      error={query.error}
      onRetry={() => {
        void query.refetch();
      }}
      canEdit={canEdit}
      busy={busy}
      heading={(row) => row.institution.trim() || "Institution not provided"}
      detail={(row) => joinDetails([row.course, row.issuing_body, row.license_number])}
      dates={(row) => ({ start: row.start_date, end: row.end_date })}
      toDraft={certificationDraft}
      emptyDraft={EMPTY_CERTIFICATION}
      createRow={(draft) =>
        create.mutateAsync({
          institution: draft.institution.trim(),
          course: draft.course.trim(),
          issuing_body: draft.issuing_body.trim(),
          license_number: draft.license_number.trim(),
          start_date: draft.start_date || null,
          end_date: draft.end_date || null,
        })
      }
      updateRow={(id, draft) =>
        update.mutateAsync({
          id,
          body: {
            institution: draft.institution.trim(),
            course: draft.course.trim(),
            issuing_body: draft.issuing_body.trim(),
            license_number: draft.license_number.trim(),
            start_date: draft.start_date || null,
            end_date: draft.end_date || null,
          },
        })
      }
      deleteRow={(id) => remove.mutateAsync(id)}
      uploadFile={(id, file) => upload.mutateAsync({ id, file })}
      deleteFile={(id) => removeFile.mutateAsync(id)}
      openFile={(id, disposition, filename) =>
        openCertificationFile(userId, id, disposition, filename)
      }
    />
  );
}

function DocumentCategorySection({
  userId,
  category,
  title,
  sectionId,
  emptyText,
  summary,
  cap,
  replaces = false,
  imagesOnly = false,
  docs,
  isPending,
  isError,
  error,
  onRetry,
  canEdit,
}: {
  userId: string;
  category: PersonnelDocumentCategory;
  title: string;
  sectionId: string;
  emptyText: string;
  summary: string;
  cap: number;
  replaces?: boolean;
  imagesOnly?: boolean;
  docs: PersonnelDocumentRecord[];
  isPending: boolean;
  isError: boolean;
  error: unknown;
  onRetry: () => void;
  canEdit: boolean;
}) {
  const upload = useUploadPersonnelDocument(userId);
  const remove = useDeletePersonnelDocument(userId);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const inputId = useId();
  const busy = upload.isPending || remove.isPending;
  const atCap = !replaces && docs.length >= cap;
  const uploadLabel = replaces && docs.length > 0 ? "Replace" : "Upload";
  const description = `${summary} ${docs.length} of ${cap}.${
    replaces
      ? " A new upload replaces the current file."
      : " A new upload adds a file."
  }${canEdit && atCap ? " This list is full." : ""}`;
  const banner = actionError ?? (isError ? errorText(error, "Could not load files.") : null);

  async function onUpload(file: File) {
    if (atCap) return;
    const problem = imagesOnly ? personnelImageRejection(file) : personnelFileRejection(file);
    if (problem) {
      setActionError(problem);
      return;
    }
    setActionError(null);
    try {
      await upload.mutateAsync({ category, file });
    } catch (err) {
      setActionError(errorText(err, "Upload failed."));
    }
  }

  async function onDelete(id: string) {
    setActionError(null);
    try {
      await remove.mutateAsync(id);
      setConfirmId(null);
    } catch (err) {
      setActionError(errorText(err, "Could not delete the file."));
    }
  }

  async function openDoc(doc: PersonnelDocumentRecord, disposition: PersonnelFileDisposition) {
    setOpeningKey(`${doc.id}:${disposition}`);
    setActionError(null);
    try {
      await openPersonnelDocument(userId, doc.id, disposition, doc.original_filename);
    } catch (err) {
      setActionError(errorText(err, "Could not open the file."));
    } finally {
      setOpeningKey(null);
    }
  }

  return (
    <RecordSection id={sectionId} title={title} description={description}>
      {banner ? (
        <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
          {banner}
        </p>
      ) : null}
      {isPending ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
          Loading files…
        </div>
      ) : isError ? (
        <button type="button" className={quietButton} onClick={onRetry}>
          Try again
        </button>
      ) : (
        <>
          {docs.length === 0 ? (
            <p className="text-sm text-muted-foreground">{emptyText}</p>
          ) : (
            <ul className="space-y-2">
              {docs.map((doc) => {
                const size = formatFileSize(doc.size);
                const uploaded = doc.created_at ? formatPersonnelDate(doc.created_at) : "";
                return (
                  <li
                    key={doc.id}
                    className="rounded-lg bg-muted/40 px-3 py-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {doc.original_filename}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {[size, uploaded].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className={quietButton}
                          disabled={openingKey !== null}
                          onClick={() => void openDoc(doc, "inline")}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className={quietButton}
                          disabled={openingKey !== null}
                          onClick={() => void openDoc(doc, "attachment")}
                        >
                          Download
                        </button>
                        {canEdit ? (
                          <button
                            type="button"
                            className={dangerButton}
                            disabled={busy}
                            onClick={() => setConfirmId(doc.id)}
                          >
                            Delete
                          </button>
                        ) : null}
                      </div>
                    </div>
                    {confirmId === doc.id ? (
                      <ConfirmPrompt
                        message="Delete this file?"
                        confirmLabel="Delete"
                        busy={busy}
                        onConfirm={() => void onDelete(doc.id)}
                        onCancel={() => setConfirmId(null)}
                      />
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
          {canEdit ? (
            <div className="mt-4">
              <FilePickerButton
                id={inputId}
                label={uploadLabel}
                accept={imagesOnly ? PERSONNEL_IMAGE_ACCEPT : PERSONNEL_FILE_ACCEPT}
                disabled={atCap || busy}
                onFile={(file) => void onUpload(file)}
              />
            </div>
          ) : null}
        </>
      )}
    </RecordSection>
  );
}

function documentStatus(done: number, needed: number): string {
  if (done >= needed) return "On file";
  if (done === 0) return "Needed";
  return `${done} of ${needed}`;
}

function DocumentChecklist({
  items,
}: {
  items: { href: string; label: string; status: string; done: boolean }[];
}) {
  const ready = items.filter((item) => item.done).length;
  return (
    <section className={cn(stitchCardClass, "p-6")} aria-labelledby="profile-documents-heading">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="profile-documents-heading" className="text-base font-semibold text-foreground">
          Documents
        </h3>
        <p className="text-xs text-muted-foreground">
          {ready} of {items.length} on file
        </p>
      </div>
      <ul className="divide-y divide-border">
        {items.map((item) => (
          <li key={item.href} className="flex items-center justify-between gap-3 py-2.5">
            <a
              href={item.href}
              className="text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {item.label}
            </a>
            <span
              className={cn(
                "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                item.done
                  ? "bg-status-approved text-on-status-approved"
                  : "bg-status-pending text-on-status-pending"
              )}
            >
              {item.status}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PersonnelRecordLists({
  userId,
  canEdit,
}: {
  userId: string;
  canEdit: boolean;
}) {
  const documents = usePersonnelDocuments(userId);
  const qualifications = useQualifications(userId);
  const certifications = useCertifications(userId);
  const rows = documents.data ?? [];
  const passport = rows.filter((doc) => doc.category === "PASSPORT");
  const nysc = rows.filter((doc) => doc.category === "NYSC");
  const proof = rows.filter((doc) => doc.category === "PROOF_OF_ADDRESS");
  const nextOfKin = rows.filter((doc) => doc.category === "NEXT_OF_KIN");
  const schoolFiles = (qualifications.data ?? []).filter((row) => row.file).length;
  const otherCertFiles = (certifications.data ?? []).filter((row) => row.file).length;
  const shared = {
    isPending: documents.isPending,
    isError: documents.isError,
    error: documents.error,
    onRetry: () => {
      void documents.refetch();
    },
    canEdit,
    userId,
  };

  return (
    <>
      <DocumentChecklist
        items={[
          {
            href: "#section-passport",
            label: "Passport photograph",
            status: documentStatus(passport.length, 1),
            done: passport.length >= 1,
          },
          {
            href: "#section-qualifications",
            label: "School certificates / statements of result",
            status: documentStatus(schoolFiles, 1),
            done: schoolFiles >= 1,
          },
          {
            href: "#section-nysc",
            label: "NYSC certificates",
            status: documentStatus(nysc.length, 1),
            done: nysc.length >= 1,
          },
          {
            href: "#section-certifications",
            label: "Other certificates and certifications",
            status: documentStatus(otherCertFiles, 1),
            done: otherCertFiles >= 1,
          },
          {
            href: "#section-proof-of-address",
            label: "Proof of address",
            status: documentStatus(proof.length, 1),
            done: proof.length >= 1,
          },
          {
            href: "#section-next-of-kin-documents",
            label: "Next of kin documents",
            status: documentStatus(nextOfKin.length, 2),
            done: nextOfKin.length >= 2,
          },
        ]}
      />
      <DocumentCategorySection
        {...shared}
        category="PASSPORT"
        title="Passport photograph"
        sectionId="section-passport"
        summary="One photo of you. JPEG, PNG, or WebP, up to 5 MB. It is the picture shown next to your name."
        emptyText="There is no passport photograph yet."
        cap={1}
        replaces
        imagesOnly
        docs={passport}
      />
      <QualificationSection userId={userId} canEdit={canEdit} />
      <DocumentCategorySection
        {...shared}
        category="NYSC"
        title="NYSC certificates"
        sectionId="section-nysc"
        summary="Your NYSC certificate, or an exemption letter. PDF, JPEG, PNG, or WebP, up to 5 MB."
        emptyText="There are no NYSC certificates yet."
        cap={PERSONNEL_LIST_CAP}
        docs={nysc}
      />
      <CertificationSection userId={userId} canEdit={canEdit} />
      <DocumentCategorySection
        {...shared}
        category="PROOF_OF_ADDRESS"
        title="Proof of address"
        sectionId="section-proof-of-address"
        summary="A utility bill or similar document addressed to your current address. PDF, JPEG, PNG, or WebP, up to 5 MB."
        emptyText="There is no proof of address yet."
        cap={1}
        replaces
        docs={proof}
      />
      <DocumentCategorySection
        {...shared}
        category="NEXT_OF_KIN"
        title="Next of kin documents"
        sectionId="section-next-of-kin-documents"
        summary="Two documents for your next of kin, such as a means of identification. PDF, JPEG, PNG, or WebP, up to 5 MB."
        emptyText="There are no next of kin documents yet."
        cap={2}
        docs={nextOfKin}
      />
    </>
  );
}
