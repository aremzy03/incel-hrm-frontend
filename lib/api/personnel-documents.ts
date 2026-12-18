import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api-client";
import type {
  CertificationRecord,
  CertificationWrite,
  PersonnelDocumentCategory,
  PersonnelDocumentRecord,
  PersonnelFileDisposition,
  PersonnelFileMeta,
  QualificationRecord,
  QualificationWrite,
} from "@/lib/types/personnel-documents";

function qualificationKey(userId: string) {
  return ["personnel-qualifications", userId] as const;
}

function certificationKey(userId: string) {
  return ["personnel-certifications", userId] as const;
}

function documentKey(userId: string) {
  return ["personnel-documents", userId] as const;
}

function asId(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function asText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asDate(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  return value.length >= 10 ? value.slice(0, 10) : value;
}

function asSize(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function asFile(value: unknown): PersonnelFileMeta | null {
  if (!value) return null;
  if (typeof value === "string") {
    return { id: "", original_filename: "Attached file", size: 0 };
  }
  if (typeof value !== "object") return null;
  const file = value as Record<string, unknown>;
  const original =
    asText(file.original_filename) || asText(file.filename) || asText(file.name);
  const id = asId(file.id);
  const size = asSize(file.size);
  if (!id && !original && size === 0) return null;
  return {
    id,
    original_filename: original || "Attached file",
    size,
  };
}

function readAttachedFile(row: Record<string, unknown>): PersonnelFileMeta | null {
  for (const key of ["file", "document", "attachment"]) {
    if (row[key] != null && row[key] !== "") {
      const meta = asFile(row[key]);
      if (meta) return meta;
    }
  }
  const filename = asText(row.original_filename);
  if (!filename) return null;
  return {
    id: asId(row.file_id),
    original_filename: filename,
    size: asSize(row.size),
  };
}

function unwrapList(data: unknown): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && "results" in data) {
    const results = (data as { results?: unknown }).results;
    if (Array.isArray(results)) return results;
  }
  return [];
}

function normalizeQualification(raw: unknown): QualificationRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = asId(row.id);
  if (!id) return null;
  return {
    id,
    school: asText(row.school),
    course: asText(row.course),
    degree: asText(row.degree),
    grade: asText(row.grade),
    start_date: asDate(row.start_date),
    end_date: asDate(row.end_date),
    file: readAttachedFile(row),
  };
}

function normalizeCertification(raw: unknown): CertificationRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = asId(row.id);
  if (!id) return null;
  return {
    id,
    institution: asText(row.institution),
    course: asText(row.course),
    issuing_body: asText(row.issuing_body),
    license_number: asText(row.license_number),
    start_date: asDate(row.start_date),
    end_date: asDate(row.end_date),
    file: readAttachedFile(row),
  };
}

function normalizeDocument(raw: unknown): PersonnelDocumentRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const id = asId(row.id);
  const category = asText(row.category).toUpperCase();
  if (
    !id ||
    (category !== "PASSPORT" &&
      category !== "NYSC" &&
      category !== "PROOF_OF_ADDRESS" &&
      category !== "NEXT_OF_KIN")
  ) {
    return null;
  }
  const nested = asFile(row.file);
  return {
    id,
    category,
    original_filename:
      asText(row.original_filename) || nested?.original_filename || "Document",
    size: row.size != null ? asSize(row.size) : (nested?.size ?? 0),
    created_at: asDate(row.created_at),
  };
}

async function apiFormPost(path: string, form: FormData): Promise<void> {
  const res = await fetch(`/api/proxy/${path}`, {
    method: "POST",
    credentials: "include",
    body: form,
  });
  if (res.status === 204) return;
  const text = await res.text();
  let data: unknown = undefined;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }
  if (!res.ok) {
    throw new ApiError(res.status, data ?? { detail: res.statusText || "Upload failed." });
  }
}

function filenameFromDisposition(header: string | null, fallback: string) {
  if (!header) return fallback;
  const encoded = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (encoded?.[1]) {
    try {
      return decodeURIComponent(encoded[1]);
    } catch {
      return encoded[1];
    }
  }
  const plain = header.match(/filename="([^"]+)"/i);
  return plain?.[1] || fallback;
}

/**
 * Open or download a private personnel file.
 * The link is requested on click and is not kept on the page.
 * S3 responds with JSON `{ url, expires_in }`. Local storage streams the file.
 */
async function openPersonnelLink(
  path: string,
  disposition: PersonnelFileDisposition,
  fallbackName: string
) {
  const res = await fetch(`/api/proxy/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ disposition }),
  });
  if (!res.ok) {
    let data: unknown;
    try {
      data = await res.json();
    } catch {
      data = { detail: res.statusText || "Could not open the file." };
    }
    throw new ApiError(res.status, data);
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const data = (await res.json()) as { url?: string };
    if (!data.url) {
      throw new ApiError(res.status, { detail: "The document link was empty." });
    }
    window.open(data.url, "_blank", "noopener,noreferrer");
    return;
  }

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const filename = filenameFromDisposition(
    res.headers.get("Content-Disposition"),
    fallbackName
  );
  if (disposition === "attachment") {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.click();
  } else {
    window.open(objectUrl, "_blank", "noopener,noreferrer");
  }
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

export async function listQualifications(userId: string) {
  const data = await apiGet<unknown>(`users/${userId}/qualifications/`);
  return unwrapList(data)
    .map(normalizeQualification)
    .filter((row): row is QualificationRecord => row !== null);
}

export async function createQualification(userId: string, body: QualificationWrite) {
  const data = await apiPost<unknown>(`users/${userId}/qualifications/`, body);
  return normalizeQualification(data);
}

export async function updateQualification(
  userId: string,
  id: string,
  body: QualificationWrite
) {
  return apiPatch<unknown>(`users/${userId}/qualifications/${id}/`, body);
}

export async function deleteQualification(userId: string, id: string) {
  return apiDelete<void>(`users/${userId}/qualifications/${id}/`);
}

export async function uploadQualificationFile(userId: string, id: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiFormPost(`users/${userId}/qualifications/${id}/file/`, form);
}

export async function deleteQualificationFile(userId: string, id: string) {
  return apiDelete<void>(`users/${userId}/qualifications/${id}/file/`);
}

export function openQualificationFile(
  userId: string,
  id: string,
  disposition: PersonnelFileDisposition,
  filename: string
) {
  return openPersonnelLink(
    `users/${userId}/qualifications/${id}/file/link/`,
    disposition,
    filename
  );
}

export async function listCertifications(userId: string) {
  const data = await apiGet<unknown>(`users/${userId}/certifications/`);
  return unwrapList(data)
    .map(normalizeCertification)
    .filter((row): row is CertificationRecord => row !== null);
}

export async function createCertification(userId: string, body: CertificationWrite) {
  const data = await apiPost<unknown>(`users/${userId}/certifications/`, body);
  return normalizeCertification(data);
}

export async function updateCertification(
  userId: string,
  id: string,
  body: CertificationWrite
) {
  return apiPatch<unknown>(`users/${userId}/certifications/${id}/`, body);
}

export async function deleteCertification(userId: string, id: string) {
  return apiDelete<void>(`users/${userId}/certifications/${id}/`);
}

export async function uploadCertificationFile(userId: string, id: string, file: File) {
  const form = new FormData();
  form.append("file", file);
  return apiFormPost(`users/${userId}/certifications/${id}/file/`, form);
}

export async function deleteCertificationFile(userId: string, id: string) {
  return apiDelete<void>(`users/${userId}/certifications/${id}/file/`);
}

export function openCertificationFile(
  userId: string,
  id: string,
  disposition: PersonnelFileDisposition,
  filename: string
) {
  return openPersonnelLink(
    `users/${userId}/certifications/${id}/file/link/`,
    disposition,
    filename
  );
}

export async function listPersonnelDocuments(userId: string) {
  const data = await apiGet<unknown>(`users/${userId}/documents/`);
  return unwrapList(data)
    .map(normalizeDocument)
    .filter((row): row is PersonnelDocumentRecord => row !== null);
}

export async function uploadPersonnelDocument(
  userId: string,
  category: PersonnelDocumentCategory,
  file: File
) {
  const form = new FormData();
  form.append("file", file);
  form.append("category", category);
  return apiFormPost(`users/${userId}/documents/`, form);
}

export async function deletePersonnelDocument(userId: string, id: string) {
  return apiDelete<void>(`users/${userId}/documents/${id}/`);
}

export function openPersonnelDocument(
  userId: string,
  id: string,
  disposition: PersonnelFileDisposition,
  filename: string
) {
  return openPersonnelLink(
    `users/${userId}/documents/${id}/link/`,
    disposition,
    filename
  );
}

export function useQualifications(userId: string) {
  return useQuery({
    queryKey: qualificationKey(userId),
    queryFn: () => listQualifications(userId),
    enabled: !!userId,
  });
}

export function useCreateQualification(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: QualificationWrite) => createQualification(userId, body),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qualificationKey(userId) });
    },
  });
}

export function useUpdateQualification(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; body: QualificationWrite }) =>
      updateQualification(userId, vars.id, vars.body),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qualificationKey(userId) });
    },
  });
}

export function useDeleteQualification(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteQualification(userId, id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qualificationKey(userId) });
    },
  });
}

export function useUploadQualificationFile(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; file: File }) =>
      uploadQualificationFile(userId, vars.id, vars.file),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qualificationKey(userId) });
    },
  });
}

export function useDeleteQualificationFile(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteQualificationFile(userId, id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qualificationKey(userId) });
    },
  });
}

export function useCertifications(userId: string) {
  return useQuery({
    queryKey: certificationKey(userId),
    queryFn: () => listCertifications(userId),
    enabled: !!userId,
  });
}

export function useCreateCertification(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CertificationWrite) => createCertification(userId, body),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: certificationKey(userId) });
    },
  });
}

export function useUpdateCertification(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; body: CertificationWrite }) =>
      updateCertification(userId, vars.id, vars.body),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: certificationKey(userId) });
    },
  });
}

export function useDeleteCertification(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCertification(userId, id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: certificationKey(userId) });
    },
  });
}

export function useUploadCertificationFile(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: string; file: File }) =>
      uploadCertificationFile(userId, vars.id, vars.file),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: certificationKey(userId) });
    },
  });
}

export function useDeleteCertificationFile(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteCertificationFile(userId, id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: certificationKey(userId) });
    },
  });
}

export function usePersonnelDocuments(userId: string) {
  return useQuery({
    queryKey: documentKey(userId),
    queryFn: () => listPersonnelDocuments(userId),
    enabled: !!userId,
  });
}

export function useUploadPersonnelDocument(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { category: PersonnelDocumentCategory; file: File }) =>
      uploadPersonnelDocument(userId, vars.category, vars.file),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: documentKey(userId) });
    },
  });
}

export function useDeletePersonnelDocument(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePersonnelDocument(userId, id),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: documentKey(userId) });
    },
  });
}
