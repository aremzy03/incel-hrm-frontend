import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError, apiGet, apiPatch, apiPost } from "@/lib/api-client";
import type {
  Publication,
  PublicationCategory,
  PublicationWritePayload,
} from "@/lib/types/publication";

const PUBLICATION_FILE_EXTENSIONS = new Set(["pdf"]);
const PUBLICATION_FILE_MAX_BYTES = 10 * 1024 * 1024;

export interface PublicationUploadInput {
  file: File;
  title?: string;
  summary?: string;
  category?: PublicationCategory;
  effective_on?: string | null;
}

const PUBLICATIONS_KEY = ["publications"];

export function usePublications(status?: string, enabled = true) {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return useQuery<Publication[]>({
    queryKey: [...PUBLICATIONS_KEY, status ?? "all"],
    queryFn: () => apiGet<Publication[]>(`publications${query}`),
    enabled,
  });
}

export function usePublication(id: string) {
  return useQuery<Publication>({
    queryKey: [...PUBLICATIONS_KEY, "detail", id],
    queryFn: () => apiGet<Publication>(`publications/${id}`),
    enabled: !!id,
  });
}

function invalidatePublications(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: PUBLICATIONS_KEY });
}

export function publicationUploadFileProblem(file: File): string | null {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!PUBLICATION_FILE_EXTENSIONS.has(extension)) {
    return "Choose a PDF file.";
  }
  if (file.size > PUBLICATION_FILE_MAX_BYTES) {
    return "That file is larger than 10 MB.";
  }
  return null;
}

async function readResponseBody(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    const text = await res.text().catch(() => "");
    return { detail: text || res.statusText || `Request failed (${res.status})` };
  }
}

export async function uploadPublication(input: PublicationUploadInput): Promise<Publication> {
  const form = new FormData();
  form.append("file", input.file);
  const title = input.title?.trim();
  if (title) form.append("title", title);
  const summary = input.summary?.trim();
  if (summary) form.append("summary", summary);
  if (input.category) form.append("category", input.category);
  if (input.effective_on) form.append("effective_on", input.effective_on);

  const res = await fetch("/api/proxy/publications/upload/", {
    method: "POST",
    credentials: "include",
    body: form,
  });
  const data = await readResponseBody(res);
  if (!res.ok) throw new ApiError(res.status, data);
  return data as Publication;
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

export async function fetchPublicationOriginal(id: string): Promise<Blob> {
  const res = await fetch(`/api/proxy/publications/${id}/original/?stream=1`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readResponseBody(res));
  }
  return res.blob();
}

export async function downloadPublicationOriginal(id: string, fallbackName: string) {
  const res = await fetch(`/api/proxy/publications/${id}/original/`, {
    method: "GET",
    credentials: "include",
  });
  if (!res.ok) {
    throw new ApiError(res.status, await readResponseBody(res));
  }

  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const data = (await res.json()) as { url?: string };
    if (!data.url) {
      throw new ApiError(res.status, { detail: "The original file link was empty." });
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
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

export function useCreatePublication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: PublicationWritePayload) =>
      apiPost<Publication>("publications", payload),
    onSuccess: () => invalidatePublications(qc),
  });
}

export function useUploadPublication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: uploadPublication,
    onSuccess: () => invalidatePublications(qc),
  });
}

export function useUpdatePublication(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: PublicationWritePayload) =>
      apiPatch<Publication>(`publications/${id}`, payload),
    onSuccess: () => invalidatePublications(qc),
  });
}

export function usePublishPublication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPost<Publication>(`publications/${id}/publish/`),
    onSuccess: () => invalidatePublications(qc),
  });
}

export function useArchivePublication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiPost<Publication>(`publications/${id}/archive/`),
    onSuccess: () => invalidatePublications(qc),
  });
}

export function publicationErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message) return err.message;
  return fallback;
}
